import Link from "next/link";
export default function Privacy() {
  return (
    <article className="panel mx-auto max-w-2xl space-y-5 leading-relaxed">
      <Link href="/" className="tool">
        ← FrogoDay
      </Link>
      <h1 className="font-display text-3xl">Your information</h1>
      <h2 className="font-display text-xl">Plans and images</h2>
      <p>
        Confirmed tasks and notebook uploads are stored on the service. Photos
        upload when selected, even before you confirm a checklist. Discarding
        edits does not delete uploaded files. The editor keeps unconfirmed text
        and exam progress on this device. If you enable private cloud sync, your drafts and exam records are also saved to your account. HSC readiness automatically syncs existing and new chapter checks, revisions, settings and assessments (including unfinished MCQs, selections, flags and supporting quotes) to your signed-in account and keeps a local copy. Local copies can remain after signing out. Practice cards, recall attempts, session history and stopping notes stay on this device. Clear them in More or enable shared-device cleanup. Generating AI flashcards sends the selected text to Frog AI. Appearance settings stay on this device.
      </p>
      <h2 className="font-display text-xl">AI and reminders</h2>
      <p>
        Photo extraction and assistant requests may send your material to AI
        services through Amazon Bedrock. Avoid uploading sensitive documents.
        You can plan manually without scanning a photo. Review email preferences
        in the account menu.
      </p>
      <h2 className="font-display text-xl">Sharing</h2>
      <p>
        Only accept invitations from someone you trust. Linked partners can see
        shared activity and content in Together. Approving a Frog list request shares
        the current day’s confirmed task titles, main Frog and completion status
        until you stop sharing in Together. Each person approves separately. Reward fulfillment may require
        a payment number that is available to the administrator. Sign out before
        sharing your device.
      </p>
      <Link href="/login" className="tool">
        Sign in
      </Link>
    </article>
  );
}
