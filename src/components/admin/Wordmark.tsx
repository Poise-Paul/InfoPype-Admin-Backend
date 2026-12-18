import React from 'react'

type Props = {
  /** Font size of "InfoPype" in px; the round "i" mark scales with it. */
  size?: number
  /** White "Info" for dark backgrounds (sidebar, login panel); ink "Info" otherwise. */
  onDark?: boolean
  className?: string
}

/**
 * The InfoPype wordmark from Figma: orange "i" mark + "Info" + orange "Pype",
 * set as live text in Bricolage Grotesque so it matches the design exactly.
 */
export function Wordmark({ size = 32, onDark = false, className }: Props) {
  return (
    <span
      className={['ip-wordmark', onDark && 'ip-wordmark--on-dark', className].filter(Boolean).join(' ')}
      style={{ '--ip-wm-size': `${size}px` } as React.CSSProperties}
      role="img"
      aria-label="InfoPype"
    >
      <img src="/brand/infopype-icon-circle.svg" alt="" />
      <span aria-hidden>
        <span className="ip-wordmark__info">Info</span>
        <span className="ip-wordmark__pype">Pype</span>
      </span>
    </span>
  )
}

export default Wordmark
