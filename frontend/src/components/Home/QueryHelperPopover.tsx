import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Check, Copy, X } from "lucide-react";
import React, { useState } from "react";

import { useT } from "@/lib/i18n";

// Helper component for code examples with copy button
function CodeExample({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);
  const t = useT();

  const copyToClipboard = () => {
    navigator.clipboard.writeText(content.replace(/<br \/>/g, "\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-gray-50 border border-gray-200 p-3 rounded-lg text-sm relative group hover:border-gray-300 transition-colors">
      <div 
        className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <Button 
          variant="ghost" 
          size="icon" 
          className="h-6 w-6 bg-white hover:bg-gray-50 rounded-md shadow-sm border border-gray-200" 
          onClick={copyToClipboard}
          title={t("home.copyToClipboard")}
        >
          {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
        </Button>
      </div>
      <code dangerouslySetInnerHTML={{ __html: content }} className="text-gray-800" />
    </div>
  );
}

export function QueryHelperPopover({ trigger }: { trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const t = useT();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent 
        className="w-[600px] max-h-[600px] overflow-y-auto p-0 border-0 shadow-2xl bg-white rounded-xl" 
        align="start" 
        side="bottom"
        alignOffset={20}
      >
        <div className="p-6 border-b bg-gradient-to-r from-blue-50 to-white">
          <div className="flex justify-between items-start">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-gray-900">{t("home.querySyntaxTitle")}</h2>
              <p className="text-sm text-gray-600">
                {t("home.querySyntaxIntroPrefix")}{" "}
                <a href="https://blevesearch.com/docs/Query-String-Query/" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline font-medium">{t("home.bleveDocsLink")}</a>
                {t("home.querySyntaxIntroSuffix")}
              </p>
            </div>
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => setOpen(false)}
              className="h-8 w-8 rounded-full hover:bg-gray-100"
            >
              <X size={18} className="text-gray-500" />
            </Button>
          </div>
        </div>

        <Tabs defaultValue="basics" className="w-full">
          <TabsList className="w-full justify-start px-6 py-3 bg-gray-50/50 border-b">
            <TabsTrigger value="basics" className="data-[state=active]:bg-white data-[state=active]:shadow-sm">{t("home.tabBasics")}</TabsTrigger>
            <TabsTrigger value="operators" className="data-[state=active]:bg-white data-[state=active]:shadow-sm">{t("home.tabOperators")}</TabsTrigger>
            <TabsTrigger value="regex" className="data-[state=active]:bg-white data-[state=active]:shadow-sm">{t("home.tabRegex")}</TabsTrigger>
            <TabsTrigger value="ranges" className="data-[state=active]:bg-white data-[state=active]:shadow-sm">{t("home.tabRanges")}</TabsTrigger>
            <TabsTrigger value="advanced" className="data-[state=active]:bg-white data-[state=active]:shadow-sm">{t("home.tabAdvanced")}</TabsTrigger>
          </TabsList>

          <TabsContent value="basics" className="p-6 space-y-6">
            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.freeTextTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.freeTextDesc")}
              </p>
              <CodeExample content="Error" />
            </div>

            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.exactMatchTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.exactMatchDesc")}
              </p>
              <CodeExample content="&quot;connection timeout&quot;" />
            </div>

            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.fieldScopingTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.fieldScopingDesc")}
              </p>
              <CodeExample content="level:error" />
            </div>

            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.wildcardTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.wildcardDesc")}
              </p>
              <CodeExample content="message:xorm*" />
              <p className="text-sm text-gray-600">{t("home.wildcardResult")}</p>
            </div>
          </TabsContent>

          <TabsContent value="operators" className="p-6 space-y-6">
            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.andTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.andDesc")}
              </p>
              <CodeExample content="+error +level:error +timeout" />
              <p className="text-sm text-gray-600">{t("home.andResult")}</p>
            </div>

            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.orTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.orDesc")}
              </p>
              <CodeExample content="error  level:warning" />
              <p className="text-sm text-gray-600">{t("home.orResult")}</p>
            </div>

            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.notTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.notDesc")}
              </p>
              <CodeExample content="error -network" />
              <p className="text-sm text-gray-600">{t("home.notResult")}</p>
            </div>
          </TabsContent>

          <TabsContent value="regex" className="p-6 space-y-6">
            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.regexTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.regexDesc")}
              </p>
              <CodeExample content="/light (beer|wine)/" />
              <p className="text-sm text-gray-600">{t("home.regexResult")}</p>
            </div>
          </TabsContent>

          <TabsContent value="ranges" className="p-6 space-y-6">
            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.rangesTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.rangesDesc")}
              </p>
              <CodeExample content={`status:>400 - Status codes greater than 400<br />latency:>=100 - Latency greater than or equal to 100<br />memory:<1024 - Memory less than 1024`} />
            </div>
          </TabsContent>

          <TabsContent value="advanced" className="p-6 space-y-6">
            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.escapingTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.escapingDescPrefix")}{" "}
                <code className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-800">+-=&|{`>`}!(){}[]^\"~*?:\/</code>{" "}
                {t("home.escapingDescSuffix")}
              </p>
              <CodeExample content="status\\:200" />
              <p className="text-sm text-gray-600">{t("home.escapingResult")}</p>
            </div>

            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.fuzzyTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.fuzzyDesc")}
              </p>
              <CodeExample content="message:timeut~" />
              <p className="text-sm text-gray-600">{t("home.fuzzyResult")}</p>
            </div>

            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t("home.tokenizationTitle")}</h3>
              <p className="text-sm text-gray-600">
                {t("home.tokenizationDesc")}
              </p>
              <CodeExample content="message:xorm*" />
            </div>
          </TabsContent>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
} 