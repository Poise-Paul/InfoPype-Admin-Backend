'use client'

import { useNav } from '@payloadcms/ui'
import { usePathname, useSearchParams } from 'next/navigation'
import React from 'react'

import { Icon, type IconName } from './icons'

export type NavItem = {
  href: string
  label: string
  icon: IconName
  exact?: boolean
  count?: string
  badge?: string
  /** Matches the posts list filtered to this status (Review queue). */
  query?: string
}
export type NavGroup = { label: string; items: NavItem[] }

type Props = {
  groups: NavGroup[]
  adminRoute: string
  user: { name: string; initials: string; role: string }
}

/** Client half of the sidebar: active link, and Payload's open/closed state on small screens. */
export function NavClient({ groups, adminRoute, user }: Props) {
  const { hydrated, navOpen, navRef, shouldAnimate } = useNav()
  const pathname = usePathname()
  const status = useSearchParams()?.get('where[status][equals]') ?? null

  const isActive = (item: NavItem) => {
    const path = item.href.split('?')[0]
    if (item.query) return pathname === path && status === item.query
    if (item.exact) return pathname === path
    if (pathname === path) return !status || !groups.some((g) => g.items.some((i) => i.query === status))
    return pathname.startsWith(`${path}/`) && !groups.some((g) => g.items.some((i) => i.exact && i.href === pathname))
  }

  const classes = ['nav', 'ip-nav', navOpen && 'nav--nav-open', shouldAnimate && 'nav--nav-animate', hydrated && 'nav--nav-hydrated']
    .filter(Boolean)
    .join(' ')

  return (
    <aside className={classes} inert={!navOpen ? true : undefined}>
      <div className="nav__scroll ip-nav__scroll" ref={navRef}>
        <a href={adminRoute} className="ip-nav__brand" aria-label="InfoPype dashboard">
          <img src="/brand/infopype-logo-on-dark.svg" alt="InfoPype" />
        </a>

        <nav className="ip-nav__groups" aria-label="Admin">
          {groups.map((group) => (
            <div key={group.label} className="ip-nav__group">
              <p className="ip-nav__group-label">{group.label}</p>
              <ul>
                {group.items.map((item) => {
                  const active = isActive(item)
                  return (
                    <li key={item.href}>
                      <a
                        href={item.href}
                        className={`ip-nav__link${active ? ' ip-nav__link--active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                      >
                        <Icon name={item.icon} />
                        <span className="ip-nav__label">{item.label}</span>
                        {item.count && <span className="ip-nav__count">{item.count}</span>}
                        {item.badge && <span className="ip-nav__badge">{item.badge}</span>}
                      </a>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="ip-nav__user">
          <a href={`${adminRoute}/account`} className="ip-nav__user-link" title="Your account">
            <span className="ip-nav__avatar">{user.initials}</span>
            <span className="ip-nav__user-text">
              <span className="ip-nav__user-name">{user.name}</span>
              {user.role && <span className="ip-nav__user-role">{user.role}</span>}
            </span>
          </a>
          <a href={`${adminRoute}/logout`} className="ip-nav__logout" title="Log out" aria-label="Log out">
            <Icon name="logout" size={16} />
          </a>
        </div>
      </div>
    </aside>
  )
}

export default NavClient
