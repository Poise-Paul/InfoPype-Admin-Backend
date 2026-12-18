import { redirect } from 'next/navigation'

// The admin site has no public pages; the news site lives on its own domain.
export default function Home() {
  redirect('/admin')
}
