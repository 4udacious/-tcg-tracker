import { redirect } from 'next/navigation'

/** The market has been taken out of the Community tab; old links (the feed's listings and sales) land on Members. */
export default function MarketPage() {
  redirect('/members')
}
