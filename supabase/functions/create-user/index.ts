/*
  Creates a Supabase account and gives it access to DS, and optionally Tik, in one step.

  Only DS superusers can call it. The service role key is used for the two things
  that need it (creating the account and its password link); the access rows are
  written with the caller's own session, so RLS applies and the audit log shows
  who did it.

  A password link is returned only for accounts created in this same call: for an
  existing account it would let the caller sign in as that person.
*/
import { createClient } from 'npm:@supabase/supabase-js@2'
import { parseNewUser } from './request.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: request.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: isSuperuser, error: accessError } = await caller.rpc('is_cmdb_superuser')
  if (accessError || isSuperuser !== true) return json({ error: 'Only a superuser can create users.' }, 403)

  const user = parseNewUser(await request.json().catch(() => null))
  if (typeof user === 'string') return json({ error: user })

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: user.email,
    email_confirm: true,
    user_metadata: { full_name: user.name },
  })
  if (createError && createError.code !== 'email_exists') return json({ error: `The account was not created: ${createError.message}` })

  // From here on the account exists: failures are reported together with whatever did work.
  const problems: string[] = []
  let link: string | null = null
  if (!createError) {
    const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email: user.email })
    if (error) problems.push(`Password link: ${error.message}`)
    else link = data.properties.action_link
  }

  // Never overwrites: adding Tik to a current admin must not turn them into a viewer.
  const { error: roleError } = await caller.from('cmdb_user_roles').upsert(
    { user_email: user.email, role: user.dsRole, ...(created?.user ? { user_id: created.user.id } : {}) },
    { onConflict: 'user_email', ignoreDuplicates: true },
  )
  if (roleError) problems.push(`DS access: ${roleError.message}`)
  if (user.tik) {
    const { error } = await caller.rpc('support_authorize_member', {
      p_email: user.email,
      p_role: user.tik.role,
      p_display_name: user.name,
      p_area: user.tik.area,
    })
    if (error) problems.push(`Tik access: ${error.message}`)
  }
  return json({ created: !createError, link, problems })
})
