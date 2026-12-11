import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page">
      <h1>Order not found</h1>
      <p>There&apos;s no order at this address.</p>
      <p>
        <Link href="/" className="back-link">
          <span aria-hidden="true">← </span>All orders
        </Link>
      </p>
    </div>
  );
}
