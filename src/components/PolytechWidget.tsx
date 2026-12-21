import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useApp } from '../context/AppContext';

const POLYTECH_ORIGIN = 'https://polytech-schedule.ru';

export function PolytechWidget({ groupId }: { groupId: string }) {
  const { theme } = useApp();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [subgroup, setSubgroup] = useState<'all' | '1' | '2'>('all');
  const [height, setHeight] = useState<number>(640);

  const embedUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set('group', groupId);
    params.set('theme', theme);
    params.set('accent', '#2563eb');
    if (subgroup !== 'all') params.set('subgroup', subgroup);
    return `${POLYTECH_ORIGIN}/embed?${params.toString()}`;
  }, [groupId, theme, subgroup]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== POLYTECH_ORIGIN) return;
      if (
        iframeRef.current &&
        event.source &&
        event.source !== iframeRef.current.contentWindow
      ) {
        return;
      }
      const data = event.data as { type?: string; height?: number } | null;
      if (!data || data.type !== 'ispo-schedule:height') return;
      const next = Number(data.height);
      if (next > 0 && next < 20000) {
        setHeight(Math.max(460, Math.ceil(next)));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-[#171717]/10 bg-white p-0.5 dark:border-[#ededed]/10 dark:bg-[#19191b]">
          {[
            { id: 'all' as const, label: 'Вся группа' },
            { id: '1' as const, label: '1 п/г' },
            { id: '2' as const, label: '2 п/г' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSubgroup(opt.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                subgroup === opt.id
                  ? 'bg-[#2563eb] text-white'
                  : 'text-[#6b6b70] hover:text-[#171717] dark:text-[#85858b] dark:hover:text-[#ededed]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <a
          href={`${POLYTECH_ORIGIN}/`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6b6b70] transition-colors hover:text-[#171717] dark:text-[#85858b] dark:hover:text-[#ededed]"
        >
          polytech-schedule.ru
          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
        </a>
      </div>

      <div className="surface-card overflow-hidden rounded-xl">
        <iframe
          ref={iframeRef}
          src={embedUrl}
          title={`Расписание ИСПО — ${groupId}`}
          loading="lazy"
          style={{ height: `${height}px` }}
          className="block w-full border-0 bg-transparent transition-[height] duration-150"
        />
      </div>
    </div>
  );
}
