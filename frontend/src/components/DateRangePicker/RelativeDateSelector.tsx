import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { calculateRelativeDate, RELATIVE_DATE_OPTIONS_WITH_ICONS, TIME_UNITS } from "@/lib/date-utils";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { useSearchQueryParamsStore } from "@/stores/useSearchQueryParams";
import { ChevronRight } from "lucide-react";
import { FC, useState } from "react";

type DateOption = {
  value: string;
  label: string;
  icon: React.ReactNode;
};

// Preset value → i18n key, so the label follows the UI language (the
// date-utils constants keep their English labels for non-UI callers).
const RELATIVE_LABEL_KEYS: Record<string, string> = {
  "last-5-minutes": "home.relLast5m",
  "last-15-minutes": "home.relLast15m",
  "last-30-minutes": "home.relLast30m",
  "last-60-minutes": "home.relLast60m",
  "last-24-hours": "home.relLast24h",
  "last-7-days": "home.relLast7d",
  "last-30-days": "home.relLast30d",
  "last-quarter": "home.relLastQuarter",
  "year-to-date": "home.relYtd",
  "last-1-year": "home.relLast1y",
  "last-10-years": "home.relLast10y",
  "all-time": "home.relAllTime",
  custom: "home.relCustom",
};

const UNIT_LABEL_KEYS: Record<string, string> = {
  minutes: "home.unitMinutes",
  hours: "home.unitHours",
  days: "home.unitDays",
  weeks: "home.unitWeeks",
  months: "home.unitMonths",
  years: "home.unitYears",
};

const DateOptionButton: React.FC<{
  option: DateOption;
  isSelected: boolean;
  onClick: () => void;
  className?: string;
}> = ({ option, isSelected, onClick, className }) => (
  <Button
    variant="ghost"
    onClick={onClick}
    className={cn(
      "w-full justify-start text-sm h-10 px-3 rounded-md",
      "hover:bg-gray-100 hover:text-gray-900 transition-colors",
      isSelected
        ? "bg-blue-50 text-blue-700 hover:bg-blue-100 hover:text-blue-800 font-medium border border-blue-200"
        : "text-gray-700",
      className
    )}
  >
    {option.icon}
    {option.label}
  </Button>
);

export const RelativeDateSelector: FC = () => {
  // Get the store directly using the hook
  const store = useSearchQueryParamsStore();
  const t = useT();
  
  const [selectedOption, setSelectedOption] = useState(store.relativeValue);

  const handleOptionChange = (value: string) => {
    setSelectedOption(value);
    store.setRelativeValue(value);
    store.setIsRelative(true);
    store.updateRelativeValue();
    store.updateUrlParams();
  };

  const handleCustomCountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const count = parseInt(e.target.value, 10);
    const nextCount = isNaN(count) ? 1 : count;
    store.setCustomRelativeCount(nextCount);
    store.setRelativeValue("custom");
    store.setIsRelative(true);
    setSelectedOption("custom");
    
    // Update the custom date range
    const now = new Date();
    const startDate = calculateRelativeDate(now, store.customRelativeUnit, nextCount, "backward");
    const endDate = now;

    // Update the store with the new dates without triggering a search
    store.setUTCTimeSince(startDate);
    store.setUTCTimeSinceMs(startDate.getTime());
    store.setUTCTimeTo(endDate);
    store.setUTCTimeToMs(endDate.getTime());
  };

  const handleCustomUnitChange = (value: string) => {
    store.setCustomRelativeUnit(value);
    store.setRelativeValue("custom");
    store.setIsRelative(true);
    setSelectedOption("custom");
    
    // Update the custom date range
    const now = new Date();
    const startDate = calculateRelativeDate(now, value, store.customRelativeCount, "backward");
    const endDate = now;
    
    // Update the store with the new dates without triggering a search
    store.setUTCTimeSince(startDate);
    store.setUTCTimeSinceMs(startDate.getTime());
    store.setUTCTimeTo(endDate);
    store.setUTCTimeToMs(endDate.getTime());
  };

  // Convert options to include rendered icons
  const dateOptions: DateOption[] = RELATIVE_DATE_OPTIONS_WITH_ICONS.map(option => ({
    ...option,
    label: t(RELATIVE_LABEL_KEYS[option.value] ?? option.label),
    icon: option.value === "custom" 
      ? <ChevronRight size={16} className="mr-2 text-gray-500" />
      : <option.icon size={16} className="mr-2 text-gray-500" />
  }));

  return (
    <div className={cn("space-y-4")}>
      <div className="grid grid-cols-2 gap-2">
        {dateOptions.map((option, index) => (
          <DateOptionButton
            key={option.value}
            option={option}
            isSelected={selectedOption === option.value}
            onClick={() => handleOptionChange(option.value)}
            className={index === 0 ? "max-w-xl" : ""}
          />
        ))}
      </div>

      {selectedOption === "custom" && (
        <div className="flex flex-wrap items-center gap-2 mt-3 p-3 bg-gray-50 rounded-md border border-gray-200">
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-700 font-medium">{t("home.customLast")}</span>
            <Input
              type="number"
              min="1"
              value={store.customRelativeCount} 
              onChange={handleCustomCountChange}
              className="w-20 h-9 px-2 text-sm border-gray-300 focus-visible:ring-blue-500/40 focus-visible:border-blue-500"
            />
          </div>
          
          <Select value={store.customRelativeUnit} onValueChange={handleCustomUnitChange}>
            <SelectTrigger className="w-32 h-9 text-sm border-gray-300">
              <SelectValue placeholder={t("home.unitMinutes")} />
            </SelectTrigger>
            <SelectContent>
              {TIME_UNITS.map((unit) => (
                <SelectItem key={unit} value={unit}>
                  {t(UNIT_LABEL_KEYS[unit] ?? unit)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label> {t("home.customAgo")}</label>
        </div>
      )}
    </div>
  );
};

export default RelativeDateSelector;
