import { BioSection } from "@/components/BioSection";
import { ContactBar } from "@/components/ContactBar";
import { ExpoGallery } from "@/components/expo/ExpoGallery";
import { Footer } from "@/components/Footer";
import { SectionHeading } from "@/components/SectionHeading";
import { SiteChrome } from "@/components/SiteChrome";
import { buildExpo } from "@/lib/expo-data";
import type { getPortfolioPageData } from "@/lib/get-portfolio";

type Props = Awaited<ReturnType<typeof getPortfolioPageData>>;

/**
 * Home page: a walk-through 3D exhibition (works, in situ, publications),
 * then the biography and contact as plain reading sections.
 */
export function PortfolioHome(props: Props) {
  const { labels, locale } = props;
  const { pieces, rooms } = buildExpo(props);

  return (
    <>
      <SiteChrome
        labels={labels}
        locale={locale}
        instagramUrl={props.instagramUrl}
        facebookUrl={props.facebookUrl}
      />
      {/* No top padding: on phones the 3D room runs under the (see-through) top bar. */}
      <div className="md:ml-[25%]">
        <ExpoGallery
          pieces={pieces}
          rooms={rooms}
          title={labels.brand}
          subtitle={labels.expo.subtitle}
          hint={labels.expo.hint}
          endLabel={labels.nav.bio}
          loadingLabel={labels.expo.loading}
          endSrc={props.heroImageUrl || "/artworks/esclaves-du-sexe.png"}
        />
        <main className="flex-grow bg-surface px-margin-mobile pt-16 md:px-10 lg:px-14">
          <section id="bio" className="scroll-mt-24 pb-section-gap">
            <SectionHeading>{labels.nav.bio}</SectionHeading>
            <BioSection labels={labels.bio} portraitSrc={props.portraitSrc} />
          </section>
          <section
            id="contact"
            aria-label={labels.nav.contact}
            className="scroll-mt-24 pt-16 pb-24"
          >
            <ContactBar labels={labels} email={props.email} />
          </section>
        </main>
        <Footer labels={labels.footer} />
      </div>
    </>
  );
}
