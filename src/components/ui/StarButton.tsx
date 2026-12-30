import type { ElementType } from 'react'
import { useDocumentTheme } from '../../hooks/useDocumentTheme'
import StarBorder, { type StarBorderProps } from './StarBorder'

// The button is filled with the accent, so the light needs a color that stands out on it.
const LIGHT_COLOR = { dark: '#ffffff', light: '#6acdee' }

/**
 * Primary button (.btn .btn-primary) with a light that travels along its border; `as="a"` makes it a link.
 * Keep it for the main actions: if everything shines, nothing stands out.
 */
export default function StarButton<T extends ElementType = 'button'>({ className = '', ...props }: StarBorderProps<T>) {
  const theme = useDocumentTheme()
  return (
    <StarBorder
      radius={6}
      thickness={1.5}
      {...(props as StarBorderProps)}
      className={`btn btn-primary ${className}`}
      color={LIGHT_COLOR[theme]}
      theme={theme}
    />
  )
}
