import { AUCTION_CONTACT } from "../lib/auctionContact";

export default function AuctionContact() {
  return (
    <section className="pub-contact au-contact">
      <p className="pub-contact-title">Hubungi kami</p>
      <p className="pub-muted">
        Kontak ini hanya untuk konfirmasi terkait lelang atau kemenangan lelang.
      </p>
      <div className="au-contact-list">
        <p>
          Telepon / WA:{" "}
          <a href={AUCTION_CONTACT.phoneHref}>{AUCTION_CONTACT.phoneLabel}</a>
        </p>
        <p>
          Email:{" "}
          <a href={"mailto:" + AUCTION_CONTACT.email}>{AUCTION_CONTACT.email}</a>
        </p>
        <p>Alamat: {AUCTION_CONTACT.address}</p>
      </div>
    </section>
  );
}
