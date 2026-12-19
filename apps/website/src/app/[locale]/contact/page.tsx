import {
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  Textarea,
} from "@repo/ui";
import { type Metadata } from "next";

import { getTranslation } from "@/app/i18n";
import { JsonLd } from "@/components/json-ld";
import { StaticPageLayout } from "@/components/static-page-layout";
import { PageBreadcrumb } from "@/components/ui/page-breadcrumb";
import { env } from "@/lib/consts";
import {
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
  generateFAQJsonLd,
  generateWebPageJsonLd,
} from "@/lib/json-ld";
import { defaultOpenGraphImages } from "@/lib/seo-metadata";
import { generateAlternatesMetadata } from "@/lib/utils";

interface ContactPageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({
  params,
}: ContactPageProps): Promise<Metadata> {
  const { locale } = await params;
  const [{ t }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "pages"),
    getTranslation(locale, "common"),
  ]);
  const alternates = generateAlternatesMetadata(env.baseUrl, "contact", locale);

  return {
    title: t("contact.title"),
    description: t("contact.subtitle"),
    alternates,
    openGraph: {
      url: alternates.canonical,
      images: defaultOpenGraphImages(tCommon("site.name")),
    },
  };
}

export default async function ContactPage({ params }: ContactPageProps) {
  const { locale } = await params;

  // Parallel fetch: both translations
  const [{ t }, { t: tNav }] = await Promise.all([
    getTranslation(locale, "pages"),
    getTranslation(locale, "navigation"),
  ]);

  const baseUrl = env.baseUrl;
  const contactUrl = `${baseUrl}/${locale}/contact`;

  // Generate JSON-LD for the contact page
  const webpageJsonLd = generateWebPageJsonLd({
    name: t("contact.title"),
    description: t("contact.subtitle"),
    url: contactUrl,
    isPartOf: {
      name: t("jsonld.organization.name"),
      url: baseUrl,
    },
  });

  const breadcrumbData = generateBreadcrumbData([
    { name: tNav("breadcrumb.home"), url: `${baseUrl}/${locale}` },
    { name: tNav("breadcrumb.contact"), url: contactUrl },
  ]);
  const breadcrumbJsonLd = generateBreadcrumbListJsonLd(breadcrumbData);

  const faqJsonLd = generateFAQJsonLd([
    {
      question: t("contact.questions.title"),
      answer: t("contact.questions.description"),
    },
    {
      question: t("contact.partnerships.title"),
      answer: t("contact.partnerships.description"),
    },
  ]);

  return (
    <>
      <JsonLd id="json-ld-webpage" data={webpageJsonLd} />
      <JsonLd id="json-ld-breadcrumb" data={breadcrumbJsonLd} />
      <JsonLd id="json-ld-faq" data={faqJsonLd} />
      <StaticPageLayout>
        <div className="space-y-12">
          {/* Breadcrumb */}
          <PageBreadcrumb
            items={[
              { label: tNav("breadcrumb.home"), href: `/${locale}` },
              { label: tNav("breadcrumb.contact"), isCurrentPage: true },
            ]}
          />

          <header>
            <h1 className="mb-8 text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl">
              {t("contact.title")}
            </h1>
            <p className="text-xl leading-relaxed text-gray-600">
              {t("contact.subtitle")}
            </p>
          </header>

          <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
            {/* Contact Form */}
            <section>
              <h2 className="mb-6 text-2xl font-bold text-gray-900">
                {t("contact.form.title")}
              </h2>
              <form
                className="space-y-6"
                toolname={t("contact.form.toolname")}
                tooldescription={t("contact.form.tooldescription")}
                toolautosubmit={t("contact.form.toolautosubmit")}
              >
                <div>
                  <Label htmlFor="name">{t("contact.form.name_label")}</Label>
                  <Input
                    type="text"
                    id="name"
                    name="name"
                    placeholder={t("contact.form.name_placeholder")}
                    required
                    toolparamdescription={t(
                      "contact.form.toolparamdescription.name"
                    )}
                  />
                </div>

                <div>
                  <Label htmlFor="email">{t("contact.form.email_label")}</Label>
                  <Input
                    type="email"
                    id="email"
                    name="email"
                    placeholder={t("contact.form.email_placeholder")}
                    required
                    toolparamdescription={t(
                      "contact.form.toolparamdescription.email"
                    )}
                  />
                </div>

                <div>
                  <Label htmlFor="phone">{t("contact.form.phone_label")}</Label>
                  <Input
                    type="tel"
                    id="phone"
                    name="phone"
                    placeholder={t("contact.form.phone_placeholder")}
                    toolparamdescription={t(
                      "contact.form.toolparamdescription.phone"
                    )}
                  />
                </div>

                <div>
                  <Label htmlFor="reason">
                    {t("contact.form.reason_label")}
                  </Label>
                  <Select name="reason" required>
                    <SelectTrigger />
                    <SelectContent>
                      <SelectItem value="question">
                        {t("contact.form.reason_question")}
                      </SelectItem>
                      <SelectItem value="partnership">
                        {t("contact.form.reason_partnership")}
                      </SelectItem>
                      <SelectItem value="other">
                        {t("contact.form.reason_other")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="subject">
                    {t("contact.form.subject_label")}
                  </Label>
                  <Input
                    type="text"
                    id="subject"
                    name="subject"
                    placeholder={t("contact.form.subject_placeholder")}
                    required
                    toolparamdescription={t(
                      "contact.form.toolparamdescription.subject"
                    )}
                  />
                </div>

                <div>
                  <Label htmlFor="message">
                    {t("contact.form.message_label")}
                  </Label>
                  <Textarea
                    id="message"
                    name="message"
                    rows={6}
                    placeholder={t("contact.form.message_placeholder")}
                    required
                    toolparamdescription={t(
                      "contact.form.toolparamdescription.message"
                    )}
                  ></Textarea>
                </div>

                <Button type="submit" className="w-full">
                  {t("contact.form.submit")}
                </Button>
              </form>
            </section>

            {/* Contact Information */}
            <section className="space-y-8">
              <div>
                <h2 className="mb-6 text-2xl font-bold text-gray-900">
                  {t("contact.info.title")}
                </h2>
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
                      <span className="text-lg text-blue-600">📧</span>
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {t("contact.info.email_label")}
                      </p>
                      <a
                        href={`mailto:${t("contact.info.email")}`}
                        dir="ltr"
                        className="inline-block text-blue-600 hover:text-blue-800"
                      >
                        {t("contact.info.email")}
                      </a>
                    </div>
                  </div>

                  {t("contact.info.phone") && (
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
                        <span className="text-lg text-blue-600">📞</span>
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">
                          {t("contact.info.phone_label")}
                        </p>
                        <a
                          href={`tel:${t("contact.info.phone")}`}
                          dir="ltr"
                          className="inline-block text-blue-600 hover:text-blue-800"
                        >
                          {t("contact.info.phone")}
                        </a>
                      </div>
                    </div>
                  )}

                  {t("contact.info.address") && (
                    <div className="flex items-start gap-3">
                      <div className="mt-1 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
                        <span className="text-lg text-blue-600">📍</span>
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">
                          {t("contact.info.address_label")}
                        </p>
                        <p className="text-gray-600">
                          {t("contact.info.address")}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <div className="mt-1 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
                      <span className="text-lg text-blue-600">🕒</span>
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {t("contact.info.hours_label")}
                      </p>
                      <p className="text-gray-600">{t("contact.info.hours")}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Questions Section */}
              <div className="rounded-lg bg-blue-50 p-6">
                <h3 className="mb-3 text-lg font-semibold text-blue-900">
                  {t("contact.questions.title")}
                </h3>
                <p className="text-blue-800">
                  {t("contact.questions.description")}
                </p>
              </div>

              {/* Partnerships Section */}
              <div className="rounded-lg bg-green-50 p-6">
                <h3 className="mb-3 text-lg font-semibold text-green-900">
                  {t("contact.partnerships.title")}
                </h3>
                <p className="text-green-800">
                  {t("contact.partnerships.description")}
                </p>
              </div>
            </section>
          </div>
        </div>
      </StaticPageLayout>
    </>
  );
}
