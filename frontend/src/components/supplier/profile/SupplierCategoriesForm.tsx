import { PROCUREMENT_CATEGORIES } from '../../../types/procurement'
import type { ProcurementCategory } from '../../../types/procurement'
import { cn } from '../../../utils/cn'
import { Card, CardDescription, CardHeader, CardTitle } from '../../ui'

export interface SupplierCategoriesFormProps {
  selectedCategories: ProcurementCategory[]
  onChange: (next: ProcurementCategory[]) => void
}

export function SupplierCategoriesForm({
  selectedCategories,
  onChange,
}: SupplierCategoriesFormProps) {
  const toggleCategory = (category: ProcurementCategory) => {
    if (selectedCategories.includes(category)) {
      onChange(selectedCategories.filter((c) => c !== category))
    } else {
      onChange([...selectedCategories, category])
    }
  }

  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Product &amp; Service Categories</CardTitle>
        <CardDescription>
          Selected categories prioritize matching open tenders on your Supplier
          Dashboard
        </CardDescription>
      </CardHeader>

      <div className="flex flex-wrap gap-2">
        {PROCUREMENT_CATEGORIES.map((category) => {
          const isSelected = selectedCategories.includes(category)
          return (
            <button
              key={category}
              type="button"
              onClick={() => toggleCategory(category)}
              aria-pressed={isSelected}
              className={cn(
                'cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors',
                isSelected
                  ? 'border-[#10B981] bg-emerald-50 text-[#059669]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-slate-300 hover:text-[#0F172A]',
              )}
            >
              {category}
            </button>
          )
        })}
      </div>
    </Card>
  )
}
