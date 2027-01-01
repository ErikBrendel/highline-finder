import { useEffect, useRef, type ReactNode } from 'react'
import { CloseButton } from './buttons.js'

/**
 * A card over everything else. The browser keeps the focus inside it and closes it on Escape.
 *
 * `onClose` is told of every way out: the button, Escape and a click beside the card.
 */
export function Dialog({ title, extras, className = '', closing, onClose, children }: {
  title: string
  /** More for the head, beside the close button. */
  extras?: ReactNode
  className?: string
  /** Closed, and still on its way out. */
  closing?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    // Otherwise the first button gets the focus, and a ring that looks like a choice already made.
    ref.current?.focus()
  }, [])
  const close = () => ref.current?.close()

  return (
    <dialog
      ref={ref}
      className={`guide ${className}`}
      aria-label={title}
      tabIndex={-1}
      data-closing={closing || undefined}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className="head">
        <strong>{title}</strong>
        {extras}
        <CloseButton onClick={close} />
      </div>
      <div className="body">{children}</div>
    </dialog>
  )
}
