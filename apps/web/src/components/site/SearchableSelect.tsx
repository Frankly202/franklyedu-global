import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SearchableSelectOption {
  value: string;
  label: string;
  hint?: string;
  keywords?: string;
}

interface SearchableSelectProps {
  name: string;
  label: string;
  value: string;
  options: readonly SearchableSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  required?: boolean;
  disabled?: boolean;
  allowClear?: boolean;
  error?: string | null;
  helperText?: string;
  id?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

/**
 * Accessible WAI-ARIA combobox with instant client-side filtering, keyboard navigation
 * (ArrowUp/Down, Home/End, Enter, Escape), and synchronized aria-invalid / aria-describedby.
 */
export function SearchableSelect({
  name,
  label,
  value,
  options,
  onChange,
  placeholder = "Select an option",
  searchPlaceholder = "Type to search...",
  emptyMessage = "No matching options found.",
  required = false,
  disabled = false,
  allowClear = false,
  error = null,
  helperText,
  id: providedId,
  inputRef: externalInputRef,
}: SearchableSelectProps) {
  const generatedId = useId();
  const baseId = providedId ?? generatedId;
  const inputId = `${baseId}-input`;
  const listboxId = `${baseId}-listbox`;
  const errorId = `${baseId}-error`;
  const helperId = `${baseId}-helper`;

  const containerRef = useRef<HTMLDivElement>(null);
  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? internalInputRef;
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  // Preserve any pre-existing saved value not present in the curated list so existing user data is never lost
  const displayValue = selectedOption ? selectedOption.label : value;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const filteredOptions = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return options;
    return options.filter((opt) => {
      const haystack = `${opt.label} ${opt.hint ?? ""} ${opt.keywords ?? ""}`.toLowerCase();
      return haystack.includes(normalized);
    });
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const selectedIdx = filteredOptions.findIndex((o) => o.value === value);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [open, filteredOptions, value]);

  useEffect(() => {
    if (!open) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const selectOption = (opt: SearchableSelectOption) => {
    onChange(opt.value);
    setOpen(false);
    setQuery("");
  };

  const handleClear = () => {
    onChange("");
    setQuery("");
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      } else if (filteredOptions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filteredOptions.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      } else if (filteredOptions.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filteredOptions.length) % filteredOptions.length);
      }
    } else if (event.key === "Home" && open && filteredOptions.length > 0) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End" && open && filteredOptions.length > 0) {
      event.preventDefault();
      setActiveIndex(filteredOptions.length - 1);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      const target = filteredOptions[activeIndex];
      if (target) selectOption(target);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setQuery("");
    } else if (event.key === "Tab" && open) {
      setOpen(false);
      setQuery("");
    }
  };

  const describedByIds: string[] = [];
  if (helperText) describedByIds.push(helperId);
  if (error) describedByIds.push(errorId);

  const activeOptionId =
    open && filteredOptions[activeIndex] ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div ref={containerRef} data-searchable-select={name} className="relative grid gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-navy">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-rose-600">
            *
          </span>
        )}
      </label>

      <input type="hidden" name={name} value={value} />

      <div className="relative flex items-center">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground"
        />
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          disabled={disabled}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          aria-required={required || undefined}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={describedByIds.length > 0 ? describedByIds.join(" ") : undefined}
          placeholder={open ? searchPlaceholder : placeholder}
          value={open ? query : displayValue}
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
              setQuery("");
            }
          }}
          onClick={() => {
            if (!disabled && !open) {
              setOpen(true);
              setQuery("");
            }
          }}
          onChange={(e) => {
            if (!open) setOpen(true);
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className={cn(
            "field min-h-11 w-full pr-16 pl-9 text-sm",
            error && "border-rose-500 bg-rose-50/40 focus:border-rose-600 focus:ring-rose-500/20",
            disabled && "cursor-not-allowed bg-muted/60 text-muted-foreground",
          )}
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {allowClear && value && !disabled && (
            <button
              type="button"
              aria-label={`Clear ${label}`}
              onClick={handleClear}
              className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-navy"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label={open ? `Close ${label} options` : `Open ${label} options`}
            onClick={() => {
              if (disabled) return;
              setOpen((prev) => {
                const next = !prev;
                if (next) {
                  setQuery("");
                  inputRef.current?.focus();
                }
                return next;
              });
            }}
            className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-navy disabled:pointer-events-none"
          >
            <ChevronDown
              aria-hidden="true"
              className={cn("h-4 w-4 transition-transform", open && "rotate-180")}
            />
          </button>
        </div>
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={label}
          className="absolute top-full right-0 left-0 z-40 mt-1 max-h-60 overflow-y-auto overscroll-contain rounded-xl border border-border bg-white p-1 shadow-xl"
        >
          {filteredOptions.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">{emptyMessage}</li>
          ) : (
            filteredOptions.map((opt, index) => {
              const isSelected = opt.value === value;
              const isActive = index === activeIndex;
              return (
                <li
                  key={opt.value}
                  id={`${listboxId}-opt-${index}`}
                  ref={(el) => {
                    optionRefs.current[index] = el;
                  }}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(e) => {
                    // Prevent input blur before selection commits
                    e.preventDefault();
                    selectOption(opt);
                  }}
                  className={cn(
                    "flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
                    isActive ? "bg-sky/10 text-navy" : "text-foreground",
                    isSelected && "font-semibold text-navy",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{opt.label}</span>
                    {opt.hint && (
                      <span className="block truncate text-xs font-normal text-muted-foreground">
                        {opt.hint}
                      </span>
                    )}
                  </span>
                  {isSelected && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-sky" />}
                </li>
              );
            })
          )}
        </ul>
      )}

      {helperText && !error && (
        <p id={helperId} className="text-xs text-muted-foreground">
          {helperText}
        </p>
      )}

      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
