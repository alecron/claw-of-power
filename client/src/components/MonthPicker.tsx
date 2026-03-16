import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { format, parse, addMonths, subMonths, isSameMonth } from 'date-fns'

interface MonthPickerProps {
  value: string | null  // "2026-03" or null for all time
  onChange: (month: string | null) => void
}

export default function MonthPicker({ value, onChange }: MonthPickerProps) {
  const now = new Date()
  const current = value ? parse(value, 'yyyy-MM', new Date()) : null

  const canGoForward = current ? !isSameMonth(current, now) : false

  const goBack = () => {
    const target = current ? subMonths(current, 1) : subMonths(now, 0)
    onChange(format(target, 'yyyy-MM'))
  }

  const goForward = () => {
    if (current) {
      const next = addMonths(current, 1)
      onChange(format(next, 'yyyy-MM'))
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="icon" onClick={goBack}>
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <span className="min-w-[140px] text-center text-sm font-medium">
        {current ? format(current, 'MMMM yyyy') : 'All Time'}
      </span>
      <Button variant="ghost" size="icon" onClick={goForward} disabled={!canGoForward && value !== null}>
        <ChevronRight className="h-4 w-4" />
      </Button>
      {value && (
        <Button variant="outline" size="sm" onClick={() => onChange(null)} className="ml-2 text-xs">
          <CalendarDays className="mr-1 h-3 w-3" /> All Time
        </Button>
      )}
    </div>
  )
}
