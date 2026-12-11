import React, { useEffect } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getSystemInfo } from '@/lib/api-client';
import { useT } from '@/lib/i18n';
import { formatBytes } from '@/lib/utils';
import { useSystemInfoStore } from '@/stores/useSystemInfoStore';

interface SystemInfoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SystemInfoModal: React.FC<SystemInfoModalProps> = ({ open, onOpenChange }) => {
  const { systemInfo, setSystemInfo, setError, setLoading, isLoading, error } =
    useSystemInfoStore();
  const t = useT();

  useEffect(() => {
    if (open) {
      // Only fetch system info if it's not already loaded
      if (!systemInfo) {
        fetchSystemInfo();
      }
    }
  }, [open, systemInfo]);

  const fetchSystemInfo = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getSystemInfo(true);
      setSystemInfo(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('header.failedToFetchSystemInfo'));
    } finally {
      setLoading(false);
    }
  };

  // Prepare memory usage data for pie chart
  const getMemoryChartData = () => {
    if (!systemInfo) return [];

    const { alloc_bytes, sys_bytes } = systemInfo.system_info.memory_usage;
    const free_bytes = sys_bytes - alloc_bytes;

    return [
      { name: t('header.memoryAllocated'), value: alloc_bytes },
      { name: t('header.memoryFree'), value: free_bytes },
    ];
  };

  // Prepare log entries data for bar chart
  const getLogDistributionData = () => {
    if (!systemInfo) return [];

    return systemInfo.storage_info.available_dates.map((date) => ({
      date,
      logs:
        systemInfo.storage_info.total_log_entries / systemInfo.storage_info.available_dates.length, // Approximation
    }));
  };

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">{t('header.systemInformation')}</DialogTitle>
          <DialogDescription>{t('header.systemInfoDescription')}</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-[200px] w-full" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Skeleton className="h-[150px] w-full" />
              <Skeleton className="h-[150px] w-full" />
            </div>
          </div>
        ) : error ? (
          <div className="p-4 bg-red-50 text-red-600 rounded-md">{error}</div>
        ) : (
          systemInfo && (
            <Tabs defaultValue="overview" className="w-full">
              <TabsList className="grid grid-cols-3 mb-4">
                <TabsTrigger value="overview">{t('header.overview')}</TabsTrigger>
                <TabsTrigger value="storage">{t('header.storageTab')}</TabsTrigger>
                <TabsTrigger value="system">{t('header.systemTab')}</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium">
                        {t('header.totalLogEntries')}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">
                        {systemInfo.storage_info.total_log_entries.toLocaleString()}
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium">
                        {t('header.storageSize')}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">
                        {formatBytes(systemInfo.storage_info.storage_size_bytes)}
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium">
                        {t('header.availableDates')}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">
                        {systemInfo.storage_info.available_dates.length}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Memory split — a 58/42 ratio doesn't need a 300 px pie.
                  Inline bar communicates the same info in 24 px and leaves
                  room for what the user actually came here to see. */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">{t('header.memoryUsage')}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {(() => {
                      const data = getMemoryChartData();
                      const total = data.reduce((s, d) => s + d.value, 0) || 1;
                      return (
                        <div className="space-y-2">
                          <div
                            className="flex h-2.5 overflow-hidden rounded-full"
                            style={{ background: 'var(--ls-bg-2)' }}
                          >
                            {data.map((d, i) => (
                              <div
                                key={d.name}
                                style={{
                                  width: `${(d.value / total) * 100}%`,
                                  background: COLORS[i % COLORS.length],
                                }}
                                title={`${d.name}: ${formatBytes(d.value)}`}
                              />
                            ))}
                          </div>
                          <div
                            className="flex flex-wrap gap-x-4 gap-y-1 text-xs"
                            style={{ color: 'var(--ls-text-2)' }}
                          >
                            {data.map((d, i) => (
                              <div key={d.name} className="flex items-center gap-1.5">
                                <span
                                  className="inline-block rounded-sm"
                                  style={{
                                    width: 8,
                                    height: 8,
                                    background: COLORS[i % COLORS.length],
                                  }}
                                />
                                <span className="font-medium">{d.name}</span>
                                <span className="font-mono tabular-nums">
                                  {formatBytes(d.value)}
                                </span>
                                <span style={{ color: 'var(--ls-text-3)' }}>
                                  ({((d.value / total) * 100).toFixed(0)}%)
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="storage" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>{t('header.storageInformation')}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {/* Two columns with min-w-0 so the long storage path
                        wraps inside its cell instead of overflowing into the
                        adjacent "Total Indices" value (the old bug rendered
                        "logsoni" + "3" stacked as "logsoni3c"). */}
                      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4">
                        <div className="min-w-0">
                          <h4 className="text-sm font-medium mb-1">
                            {t('header.storageDirectory')}
                          </h4>
                          <p
                            className="text-sm font-mono bg-gray-100 p-2 rounded break-all"
                            style={{ wordBreak: 'break-all' }}
                            title={systemInfo.storage_info.storage_directory}
                          >
                            {systemInfo.storage_info.storage_directory}
                          </p>
                        </div>
                        <div>
                          <h4 className="text-sm font-medium mb-1">{t('header.totalIndices')}</h4>
                          <p className="text-2xl font-bold tabular-nums">
                            {systemInfo.storage_info.total_indices}
                          </p>
                        </div>
                      </div>

                      <div>
                        <h4 className="text-sm font-medium mb-2">{t('header.availableDates')}</h4>
                        <div className="flex flex-wrap gap-2">
                          {systemInfo.storage_info.available_dates.map((date) => (
                            <Badge key={date}>{date}</Badge>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h4 className="text-sm font-medium mb-2">{t('header.logDistribution')}</h4>
                        <div className="h-[200px]">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={getLogDistributionData()}>
                              <XAxis dataKey="date" />
                              <YAxis />
                              <Tooltip formatter={(value) => [value, t('header.logs')]} />
                              <Bar dataKey="logs" fill="#8884d8" />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="system" className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Card>
                    <CardHeader>
                      <CardTitle>{t('header.systemDetails')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="font-medium">{t('header.hostname')}</div>
                          <div>{systemInfo.system_info.hostname}</div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="font-medium">{t('header.osType')}</div>
                          <div>{systemInfo.system_info.os_type}</div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="font-medium">{t('header.architecture')}</div>
                          <div>{systemInfo.system_info.architecture}</div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="font-medium">{t('header.goVersion')}</div>
                          <div>{systemInfo.system_info.go_version}</div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="font-medium">{t('header.cpuCores')}</div>
                          <div>{systemInfo.system_info.num_cpu}</div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>{t('header.memory')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="font-medium">{t('header.inUse')}</div>
                          <div>{formatBytes(systemInfo.system_info.memory_usage.alloc_bytes)}</div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="font-medium">{t('header.reservedFromOs')}</div>
                          <div>{formatBytes(systemInfo.system_info.memory_usage.sys_bytes)}</div>
                        </div>
                        {/* Go-runtime internals hidden by default — useful for
                          diagnostics but noise for everyday users. */}
                        <details className="pt-1">
                          <summary
                            className="cursor-pointer text-xs"
                            style={{ color: 'var(--ls-text-3)' }}
                          >
                            {t('header.runtimeDetails')}
                          </summary>
                          <div
                            className="mt-1.5 space-y-1 text-xs"
                            style={{ color: 'var(--ls-text-2)' }}
                          >
                            <div className="grid grid-cols-2 gap-2">
                              <div>{t('header.cumulativeAllocated')}</div>
                              <div>
                                {formatBytes(systemInfo.system_info.memory_usage.total_alloc_bytes)}
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>{t('header.gcCycles')}</div>
                              <div>{systemInfo.system_info.memory_usage.num_gc}</div>
                            </div>
                          </div>
                        </details>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>
            </Tabs>
          )
        )}
      </DialogContent>
    </Dialog>
  );
};

export default SystemInfoModal;
