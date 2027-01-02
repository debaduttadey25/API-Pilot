import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

interface OptionSelectProps<T extends string> {
  label: string
  value: T
  options: readonly (readonly [T, string])[]
  onChange: (value: T) => void
}

export function OptionSelect<T extends string>(props: OptionSelectProps<T>) {
  return (
    <Select value={props.value} onValueChange={(v) => props.onChange(v as T)}>
      <SelectTrigger size="sm" aria-label={props.label} className="w-48 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {props.options.map(([value, text]) => (
          <SelectItem key={value} value={value} className="text-xs">
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
