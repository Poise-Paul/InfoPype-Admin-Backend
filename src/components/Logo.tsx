import React from 'react'

/** Login screen: full InfoPype lockup, centred. */
export const Logo = () => (
  <div className="ip-login-logo">
    <img src="/brand/infopype-icon-circle.svg" alt="" width={64} height={64} className="ip-login-logo__icon" />
    <img src="/brand/infopype-wordmark.svg" alt="InfoPype" className="ip-login-logo__wordmark" />
    <p className="ip-login-logo__tag">Newsroom admin</p>
  </div>
)

export default Logo
