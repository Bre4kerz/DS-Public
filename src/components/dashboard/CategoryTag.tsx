import { categoryIcon, categoryLabel } from './categoryIcons'

/** Inline category name with its icon, for lists and search results. */
export default function CategoryTag({ category }: { category: string }) {
  const Icon = categoryIcon(category)
  return (
    <span className="inline-flex items-center gap-1 align-middle">
      <Icon size={11} className="flex-shrink-0 text-muted" aria-hidden="true" />
      {categoryLabel(category)}
    </span>
  )
}
