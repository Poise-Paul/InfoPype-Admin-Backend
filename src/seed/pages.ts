/**
 * Starter drafts for the footer pages (About us, Careers, Privacy, Terms, Cookies, Corrections).
 * Run once: npx payload run src/seed/pages.ts
 * Creates each page as a DRAFT only if no page with that slug exists, so it never overwrites edits.
 * Text in [square brackets] is for you to fill in. Have the legal pages checked before publishing.
 */
import config from '@payload-config'
import { getPayload } from 'payload'

type Node = Record<string, unknown>
const text = (t: string, format = 0): Node => ({ type: 'text', text: t, format, version: 1, detail: 0, mode: 'normal', style: '' })
const block = { version: 1, direction: 'ltr', format: '', indent: 0 }
const p = (...parts: (string | Node)[]): Node => ({
  type: 'paragraph',
  ...block,
  textFormat: 0,
  children: parts.map((x) => (typeof x === 'string' ? text(x) : x)),
})
const b = (t: string) => text(t, 1)
const h = (t: string): Node => ({ type: 'heading', tag: 'h2', ...block, children: [text(t)] })
const ul = (...items: string[]): Node => ({
  type: 'list',
  listType: 'bullet',
  tag: 'ul',
  start: 1,
  ...block,
  children: items.map((it, i) => ({ type: 'listitem', value: i + 1, ...block, children: [text(it)] })),
})
const doc = (...children: Node[]) => ({ root: { type: 'root', ...block, children } })
const reviewNote = p(b('Draft for review. '), 'Fill in anything in [square brackets], have this page checked, then delete this line and publish.')

const PAGES = [
  {
    title: 'About us',
    slug: 'about-us',
    footer: 'infopype',
    order: 1,
    intro: 'InfoPype is where Africa gets its news and its gist: fast, clear and from the people living it.',
    content: doc(
      p(b('Draft. '), 'Check the details in [square brackets], then delete this line and publish.'),
      p(
        'InfoPype started in Lagos with a simple idea: the stories people are talking about on the street deserve the same care as the ones in the headlines. We cover news, politics, business, sport, technology, entertainment and the everyday gist, in plain language and without the waffle.',
      ),
      h('What we do'),
      ul(
        'Breaking news and the stories behind them, checked before we publish.',
        'Quick gists: every story starts with the key points, so you can get it in seconds.',
        'Un-Confirmed: rumours we are still checking, clearly labelled and updated when we know more.',
        'Country editions, starting with Nigeria, so you see what matters where you live.',
      ),
      h('How we work'),
      p(
        'We name our sources wherever we can, we separate news from opinion, and we label anything we have not confirmed. When we get something wrong, we fix it and say so: see our ',
        b('Corrections'),
        ' page.',
      ),
      h('Who we are'),
      p('InfoPype is published by InfoPype Media Ltd, [registered office address]. [Add a line about the team or founders.]'),
      h('Get in touch'),
      p('Story tips, feedback or partnership ideas: [contact email]. To advertise with us, use the Advertise link at the bottom of every page.'),
    ),
  },
  {
    title: 'Careers',
    slug: 'careers',
    footer: 'infopype',
    order: 2,
    intro: 'Help us build the newsroom Africa talks about.',
    content: doc(
      p(b('Draft. '), 'Add your current openings, then delete this line and publish.'),
      p(
        'We are a small team that moves fast. We look for people who are curious, who check their facts and who can explain a complicated story to their aunt and their boss in the same breath.',
      ),
      h('Open roles'),
      p('[List each role with a one-line description, location and whether it is remote. If there are none right now, say so and invite people to send their CV anyway.]'),
      h('What we look for'),
      ul(
        'Reporters and correspondents across Nigeria, and soon across Africa.',
        'Editors who are fast, fair and calm under pressure.',
        'Video, social and design people who can tell a story in 30 seconds.',
        'Sales and partnerships people who understand African brands.',
      ),
      h('How to apply'),
      p('Send your CV and two or three examples of your work to [careers email], with the role in the subject line. We reply to everyone, even if the answer is "not right now".'),
    ),
  },
  {
    title: 'Privacy policy',
    slug: 'privacy',
    footer: 'legal',
    order: 1,
    intro: 'What we collect when you read, comment or subscribe, why we collect it, and your rights.',
    content: doc(
      reviewNote,
      p(
        'This policy explains how InfoPype Media Ltd ("InfoPype", "we") handles personal information when you use our websites. We aim to comply with the Nigeria Data Protection Act 2023 and the data protection laws of the other countries where our editions are read.',
      ),
      h('What we collect'),
      ul(
        'Newsletter: your email address and the edition you signed up from.',
        'Comments: your email address (to send you a sign-in code), the display name you choose and what you post.',
        'Reactions and reading: an anonymous device ID stored in a cookie, and counts of which stories are read. We do not link these to your name.',
        'Messages you send us, for example story tips or advertising enquiries.',
        'Basic technical information such as your browser type and approximate country, used to show the right edition and keep the site secure.',
      ),
      h('Why we use it'),
      ul(
        'To send the newsletter you asked for. Every email has an unsubscribe link.',
        'To let you comment and to keep the comments safe and civil.',
        'To understand which stories people read, so we can do more of what works.',
        'To prevent spam, abuse and fraud.',
      ),
      h('Who we share it with'),
      p(
        'We do not sell your personal information. We use trusted service providers to run the site, for example hosting, our database, email delivery and spam protection. They only process information on our instructions. Advertisers on our site may set their own cookies; see our Cookies page.',
      ),
      h('How long we keep it'),
      p('[Set out retention periods, for example: newsletter details until you unsubscribe; comments for as long as they are published; messages for up to two years.]'),
      h('Your rights'),
      p(
        'You can ask to see, correct or delete the personal information we hold about you, or object to how we use it. Email [privacy contact email] and we will reply within [30] days. You can also complain to the Nigeria Data Protection Commission.',
      ),
      h('Contact'),
      p('InfoPype Media Ltd, [registered office address]. Data protection contact: [privacy contact email].'),
    ),
  },
  {
    title: 'Terms of use',
    slug: 'terms',
    footer: 'legal',
    order: 2,
    intro: 'The rules for using InfoPype, commenting and sharing our stories.',
    content: doc(
      reviewNote,
      p('By using InfoPype you agree to these terms. If you do not agree, please do not use the site.'),
      h('Our content'),
      p(
        'Stories, photos, videos and graphics on InfoPype belong to InfoPype Media Ltd or the people who licensed them to us. You are welcome to share links and short quotes with credit to InfoPype. Please do not copy whole stories or images without our written permission.',
      ),
      h('Comments'),
      ul(
        'Be respectful. No hate speech, threats, harassment or personal attacks.',
        'No spam, scams or advertising.',
        'Do not post anything that is false and harmful, or that breaks the law.',
        'You are responsible for what you post. We may hold, edit or remove comments, and block accounts that break these rules.',
      ),
      h('Un-Confirmed stories'),
      p('Stories in our Un-Confirmed section are reports we are still checking. They are clearly labelled and should not be relied on as fact until we update them.'),
      h('Advertising'),
      p('Ads and sponsored links are labelled. We are not responsible for the products, services or websites of advertisers.'),
      h('Liability'),
      p('[Add a limitation of liability clause suitable for Nigerian law.]'),
      h('Changes'),
      p('We may update these terms. The date at the top of this page shows when they last changed.'),
      h('Contact'),
      p('Questions about these terms: [contact email].'),
    ),
  },
  {
    title: 'Cookies',
    slug: 'cookies',
    footer: 'legal',
    order: 3,
    intro: 'The small files we store in your browser, and what each one is for.',
    content: doc(
      reviewNote,
      p('A cookie is a small file a website stores in your browser. We keep ours to a minimum and do not use them to build a profile of you.'),
      h('Cookies we set'),
      ul(
        'ip_device: an anonymous ID so your story reactions (🔥😂😮😡🙏) are remembered and only counted once. Lasts up to two years.',
        'ip_reader: keeps you signed in to comment after you enter your email code.',
        'ip_ad_preview: only for our staff and advertisers previewing sample ads. Lasts up to seven days.',
      ),
      h('Other storage'),
      p('We also store a note in your browser so we do not keep showing you the "local edition" suggestion, and a note for each story so a reload is not counted as a second read.'),
      h('Other companies'),
      p(
        'Some advertisers and services we use may set their own cookies, for example spam protection on the comment form or ads supplied by advertising networks. [List any ad networks or analytics tools you add.]',
      ),
      h('Your choices'),
      p('You can block or delete cookies in your browser settings. The site still works, but reactions and comment sign-in will not be remembered.'),
    ),
  },
  {
    title: 'Corrections',
    slug: 'corrections',
    footer: 'legal',
    order: 4,
    intro: 'When we get something wrong, we fix it and tell you.',
    content: doc(
      reviewNote,
      p('Accuracy matters to us. If a story contains a mistake, we correct it as quickly as we can.'),
      h('How we correct stories'),
      ul(
        'Small fixes, such as a misspelled name or a typo, are corrected straight away.',
        'Mistakes of fact are corrected and a note is added at the end of the story saying what changed and when.',
        'Stories in Un-Confirmed are updated, or taken down, once we know more.',
        'If a story is seriously wrong, we may remove it and explain why.',
      ),
      h('Report a mistake'),
      p('Email [contact email] with a link to the story and what you think is wrong. We read every message and aim to reply within [2 working days].'),
      h('Right of reply'),
      p('If you are named in a story and want to respond, contact us at the same address. We will consider adding your response to the story.'),
    ),
  },
] as const

const payload = await getPayload({ config })
for (const page of PAGES) {
  const existing = await payload.find({ collection: 'pages', where: { slug: { equals: page.slug } }, limit: 1, depth: 0 })
  if (existing.docs.length) {
    console.log(`skip  ${page.slug} (already exists)`)
    continue
  }
  await payload.create({ collection: 'pages', data: { ...page, status: 'draft' } as never })
  console.log(`added ${page.slug} (draft)`)
}
process.exit(0)
