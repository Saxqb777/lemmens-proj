import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy · CardDex", description: "What CardDex keeps, why, and how to remove it." };

const CONTACT = "saaqibkhan58@gmail.com";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <div className="flex flex-col gap-2 text-[15px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-7 px-6 pb-14 pt-10">
      <div className="flex flex-col gap-2">
        <Link href="/" className="text-[17px] font-semibold tracking-tight">CardDex</Link>
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight">Privacy</h1>
        <p className="font-mono text-xs text-muted">Last updated 11 December 2026</p>
      </div>

      <Section title="What we keep">
        <p>From Google sign-in: your name, email address and profile picture. Nothing else from your Google account.</p>
        <p>Cards you add: the photos you take, the details read from them (name, role, company, phone, email, website), and any notes you write.</p>
        <p>Your own cards, including IDs and memberships if you add them, and a scrambled (hashed) copy of your sharing PIN. We never store the PIN itself.</p>
        <p>Share links you create, and when someone opens or saves a card you sent.</p>
      </Section>

      <Section title="How it is used">
        <p>Only to run CardDex for you: reading cards, sorting your binder, and sharing the cards you choose to share. No ads, no selling or renting your data, no tracking across other sites.</p>
      </Section>

      <Section title="Who else handles it">
        <p>Card photos are sent to Anthropic&apos;s Claude API so the details can be read. Anthropic does not use this data to train its models.</p>
        <p>Data is stored with Neon (database) and Vercel (hosting and photo storage), in the United States.</p>
        <p>Sign-in is handled by Google.</p>
      </Section>

      <Section title="Personal cards">
        <p>Photos of IDs, memberships and other personal cards are encrypted before they are stored. They can only be shared with your PIN, through a link that expires and that you can cancel at any time. People who open such a link can view the card but not save it.</p>
      </Section>

      <Section title="Cards you share">
        <p>Anyone with a link to one of your business cards can see it and save it to their contacts. Once saved, that copy is theirs.</p>
      </Section>

      <Section title="Deleting your data">
        <p>You can delete any card in the app, which removes it and its photos. To delete your whole account and everything in it, email{" "}
          <a href={`mailto:${CONTACT}`} className="text-text underline underline-offset-4">{CONTACT}</a> from the address you sign in with. We do it within 30 days.</p>
      </Section>

      <Section title="Contact">
        <p>Questions about privacy: <a href={`mailto:${CONTACT}`} className="text-text underline underline-offset-4">{CONTACT}</a>.</p>
      </Section>
    </main>
  );
}
