import { type ReactNode, useEffect, useId, useRef, useState } from 'react'

interface Props {
  /** 버튼이 무엇을 알려 주는지 */
  label: string
  /** i 대신 보여 줄, 지금은 고를 수 없는 말 */
  trigger?: string
  children: ReactNode
}

/** i 표시. 마우스를 올리거나, 누르거나, 키보드로 옮겨 오면 설명이 열린다. */
export function InfoTip({ label, trigger, children }: Props) {
  const id = useId()
  const ref = useRef<HTMLSpanElement>(null)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    const handlePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && ref.current?.contains(event.target)) return
      setIsOpen(false)
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('pointerdown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [isOpen])

  return (
    <span
      ref={ref}
      className="tip"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setIsOpen(true)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') setIsOpen(false)
      }}
    >
      <button
        type="button"
        className={trigger && 'unavailable'}
        aria-label={trigger ? undefined : label}
        aria-disabled={trigger ? true : undefined}
        aria-describedby={isOpen ? id : undefined}
        onClick={() => {
          setIsOpen(true)
        }}
        onFocus={() => {
          setIsOpen(true)
        }}
        onBlur={() => {
          setIsOpen(false)
        }}
      >
        {trigger ?? 'i'}
      </button>
      {isOpen && (
        <span id={id} role="tooltip">
          {children}
        </span>
      )}
    </span>
  )
}
