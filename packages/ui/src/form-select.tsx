"use client";

import { cn } from "@repo/utils";
import * as React from "react";

import { Label } from "./label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

export interface FormSelectOption {
  value: string;
  label: string;
}

export interface FormSelectProps {
  label?: string;
  error?: string;
  options: FormSelectOption[];
  placeholder?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
  ref?: React.Ref<HTMLButtonElement>;
}

function FormSelect({
  label,
  error,
  options,
  placeholder,
  value,
  onValueChange,
  disabled,
  id,
  className,
  ref,
  ...props
}: FormSelectProps) {
  // Generate a unique id unconditionally (React Hooks rule)
  const generatedId = React.useId();
  const selectId = id ?? generatedId;

  return (
    <div className="space-y-2">
      {label ? <Label htmlFor={selectId}>{label}</Label> : null}
      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger
          ref={ref}
          id={selectId}
          className={cn(error ? "border-red-500" : "", className)}
          {...props}
        >
          <SelectValue placeholder={placeholder || "Select an option"} />
        </SelectTrigger>
        <SelectContent>
          {options.map(option => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? (
        <p className="text-sm text-red-500" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export { FormSelect };
