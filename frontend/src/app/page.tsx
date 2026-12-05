import Link from "next/link";

// Static-export entry point. The patient portal is the default landing role;
// the meta refresh keeps deep-link behaviour working without a server.
export default function Index() {
  return (
    <main id="main" tabIndex={-1}>
      <meta httpEquiv="refresh" content="0; url=./patient/" />
      <p>
        Opening MediLink BD… <Link href="/patient/">Continue to the patient app</Link>
      </p>
    </main>
  );
}
