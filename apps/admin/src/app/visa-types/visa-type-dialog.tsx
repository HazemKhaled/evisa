"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type Country, type VisaType } from "@repo/database";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormCheckbox,
  FormInput,
  FormTextarea,
  toast,
} from "@repo/ui";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import {
  createVisaType,
  getVisaTypeWithI18n,
  updateVisaType,
} from "@/actions/visa-types";
import { ArrayField } from "@/components/forms/array-field";
import { CountrySelect } from "@/components/forms/country-select";
import {
  I18nTabs,
  type Locale,
  SUPPORTED_LOCALES,
} from "@/components/forms/i18n-tabs";

const visaTypeI18nSchema = z.object({
  locale: z.string(),
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
});

const optionalNonNegativeNumber = z.preprocess(value => {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? value : parsed;
}, z.number().min(0).nullable().optional());

const visaTypeSchema = z.object({
  destinationCode: z.string().min(2, "Destination is required"),
  type: z.string().min(1, "Type is required"),
  duration: optionalNonNegativeNumber,
  maxStay: optionalNonNegativeNumber,
  processingTime: optionalNonNegativeNumber,
  fee: optionalNonNegativeNumber,
  currency: z.string().default("USD"),
  isFree: z.boolean(),
  sourceUrl: z.string().url("Must be a valid URL").or(z.literal("")).optional(),
  lastVerifiedAt: z.string().optional(),
  requiresInterview: z.boolean(),
  isMultiEntry: z.boolean(),
  isActive: z.boolean(),
  i18n: z.array(visaTypeI18nSchema),
});

type VisaTypeFormData = z.infer<typeof visaTypeSchema>;

interface VisaTypeDialogProps {
  open: boolean;
  onClose: () => void;
  visaType?: VisaType | null;
  countries: Country[];
}

export function VisaTypeDialog({
  open,
  onClose,
  visaType,
  countries,
}: VisaTypeDialogProps): React.JSX.Element {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [i18nData, setI18nData] = useState<
    Record<string, { name: string; description?: string }>
  >({});
  const [requirements, setRequirements] = useState<string[]>([]);
  const [documents, setDocuments] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    setValue,
  } = useForm({
    resolver: zodResolver(visaTypeSchema),
    defaultValues: {
      destinationCode: "",
      type: "",
      duration: null,
      maxStay: null,
      processingTime: null,
      fee: null,
      currency: "USD",
      isFree: false,
      sourceUrl: "",
      lastVerifiedAt: "",
      requiresInterview: false,
      isMultiEntry: false,
      isActive: true,
      i18n: [],
    },
  });

  useEffect(() => {
    if (open && visaType) {
      let cancelled = false;

      void (async () => {
        setIsLoading(true);
        try {
          const data = await getVisaTypeWithI18n(visaType.id);
          if (!cancelled && data) {
            setValue("destinationCode", data.visaType.destinationCode);
            setValue("type", data.visaType.type);
            setValue("duration", data.visaType.duration);
            setValue("maxStay", data.visaType.maxStay);
            setValue("processingTime", data.visaType.processingTime);
            setValue("fee", data.visaType.fee);
            setValue("currency", data.visaType.currency);
            setValue("isFree", data.visaType.isFree);
            setValue("sourceUrl", data.visaType.sourceUrl ?? "");
            setValue(
              "lastVerifiedAt",
              data.visaType.lastVerifiedAt
                ? new Date(data.visaType.lastVerifiedAt)
                    .toISOString()
                    .slice(0, 10)
                : ""
            );
            setValue("requiresInterview", data.visaType.requiresInterview);
            setValue("isMultiEntry", data.visaType.isMultiEntry);
            setValue("isActive", data.visaType.isActive);

            setRequirements(data.visaType.requirements ?? []);
            setDocuments(data.visaType.documents ?? []);

            const i18nMap: Record<
              string,
              { name: string; description?: string }
            > = {};
            data.i18n.forEach(item => {
              i18nMap[item.locale] = {
                name: item.name,
                description: item.description ?? undefined,
              };
            });
            setI18nData(i18nMap);
          }
        } finally {
          if (!cancelled) {
            setIsLoading(false);
          }
        }
      })();

      return () => {
        cancelled = true;
      };
    } else if (!open) {
      reset();
      setI18nData({});
      setRequirements([]);
      setDocuments([]);
    }
  }, [open, visaType, reset, setValue]);

  const handleI18nChange = (
    locale: Locale,
    field: string,
    value: string
  ): void => {
    setI18nData(prev => ({
      ...prev,
      [locale]: {
        ...prev[locale],
        [field]: value,
      },
    }));
  };

  const onSubmit = async (data: VisaTypeFormData): Promise<void> => {
    setIsSubmitting(true);

    const i18nArray = Object.entries(i18nData)
      .filter(([, value]) => value.name?.trim())
      .map(([locale, value]) => ({
        locale,
        name: value.name,
        description: value.description,
      }));

    const formData = {
      ...data,
      destinationCode: data.destinationCode.toUpperCase(),
      duration: data.duration ?? null,
      maxStay: data.maxStay ?? null,
      processingTime: data.processingTime ?? null,
      fee: data.fee ?? null,
      sourceUrl: data.sourceUrl?.trim() || null,
      lastVerifiedAt: data.lastVerifiedAt?.trim() || null,
      requirements: requirements.length > 0 ? requirements : undefined,
      documents: documents.length > 0 ? documents : undefined,
      i18n: i18nArray,
    };

    const result = visaType
      ? await updateVisaType({ ...formData, id: visaType.id })
      : await createVisaType(formData);

    setIsSubmitting(false);

    if (result.success) {
      onClose();
    } else {
      toast.error(result.error ?? "Failed to save visa type");
    }
  };

  return (
    <Dialog open={open} onOpenChange={isOpen => !isOpen && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {visaType ? "Edit Visa Type" : "Add Visa Type"}
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="py-8 text-center">Loading...</div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Destination Country
                </label>
                <CountrySelect
                  countries={countries}
                  {...register("destinationCode")}
                  error={errors.destinationCode?.message}
                  placeholder="Select destination"
                />
              </div>
              <FormInput
                label="Visa Type"
                placeholder="e.g., tourist, business, transit"
                {...register("type")}
                error={errors.type?.message}
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <FormInput
                label="Duration (days)"
                type="number"
                placeholder="Leave blank if unknown"
                {...register("duration")}
                error={errors.duration?.message}
              />
              <FormInput
                label="Max Stay (days)"
                type="number"
                placeholder="Optional"
                {...register("maxStay")}
                error={errors.maxStay?.message}
              />
              <FormInput
                label="Processing Time (days)"
                type="number"
                placeholder="Leave blank if unknown"
                {...register("processingTime")}
                error={errors.processingTime?.message}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormInput
                label="Fee"
                type="number"
                step="0.01"
                placeholder="Leave blank if unknown"
                {...register("fee")}
                error={errors.fee?.message}
              />
              <FormInput
                label="Currency"
                placeholder="USD"
                {...register("currency")}
                error={errors.currency?.message}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormInput
                label="Official source URL"
                type="url"
                placeholder="https://..."
                {...register("sourceUrl")}
                error={errors.sourceUrl?.message}
              />
              <FormInput
                label="Last verified at"
                type="date"
                {...register("lastVerifiedAt")}
                error={errors.lastVerifiedAt?.message}
              />
            </div>

            <div className="grid grid-cols-4 gap-4">
              <FormCheckbox label="Explicitly free" {...register("isFree")} />
              <FormCheckbox
                label="Requires Interview"
                {...register("requiresInterview")}
              />
              <FormCheckbox label="Multi Entry" {...register("isMultiEntry")} />
              <FormCheckbox label="Active" {...register("isActive")} />
            </div>

            <ArrayField
              label="Requirements"
              value={requirements}
              onChange={setRequirements}
              placeholder="e.g., Valid passport"
            />

            <ArrayField
              label="Required Documents"
              value={documents}
              onChange={setDocuments}
              placeholder="e.g., passport_copy"
            />

            <div>
              <h3 className="mb-4 text-lg font-semibold">
                Multilingual Content
              </h3>
              <I18nTabs>
                {locale => (
                  <div className="space-y-4">
                    <FormInput
                      label="Visa Type Name"
                      placeholder={`Enter name in ${SUPPORTED_LOCALES.find(l => l.code === locale)?.name}`}
                      value={i18nData[locale]?.name ?? ""}
                      onChange={e =>
                        handleI18nChange(locale, "name", e.target.value)
                      }
                    />
                    <FormTextarea
                      label="Description (Optional)"
                      placeholder="Visa description"
                      value={i18nData[locale]?.description ?? ""}
                      onChange={e =>
                        handleI18nChange(locale, "description", e.target.value)
                      }
                      rows={3}
                    />
                  </div>
                )}
              </I18nTabs>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : visaType ? "Update" : "Create"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
