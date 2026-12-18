import React from 'react'

import { Wordmark } from './admin/Wordmark'

/** Login screen: full InfoPype lockup, centred. */
export const Logo = () => (
  <div className="ip-login-logo">
    <Wordmark size={40} />
    <p className="ip-login-logo__tag">Newsroom admin</p>
  </div>
)

export default Logo
