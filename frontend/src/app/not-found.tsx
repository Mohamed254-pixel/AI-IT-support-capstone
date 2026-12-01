import Link from "next/link";
export default function NotFound() {
  return (
    <div className="empty-state">
      <p className="eyebrow">404</p>
      <h1>This page couldn’t be found.</h1>
      <p>Let’s get you back to your workspace.</p>
      <Link className="button primary" href="/">
        Back to overview
      </Link>
    </div>
  );
}
