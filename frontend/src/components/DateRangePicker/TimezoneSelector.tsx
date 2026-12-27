import { TimezoneSelectorCommon } from "@/components/common/TimezoneSelectorCommon";
import { useSearchQueryParamsStore } from "@/stores/useSearchQueryParams";
import { useT } from "@/lib/i18n";
import { FC } from "react";

export const TimezoneSelector: FC = () => {
  const { timeZone, setTimeZone } = useSearchQueryParamsStore();
  const t = useT();

  return (
    <div className={"space-y-1"}>
      <label className="text-sm font-medium">{t("home.timezoneLabel")}</label>
      <TimezoneSelectorCommon 
        selectedTimezone={timeZone} 
        onTimezoneChange={setTimeZone}
      />
    </div>
  );
};

export default TimezoneSelector;
