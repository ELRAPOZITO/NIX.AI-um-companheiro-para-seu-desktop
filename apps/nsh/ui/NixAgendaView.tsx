import { cleanup, computed, Keyboard, Scroll, signal, Text, View } from "nsh";
import { Button, Input } from "nsh/base";
import { formatDate, localized, t } from "../i18n";
import { nixAgendaWeeks, nixDayKey, nixEventTitleLimit, type NixAgendaEvent } from "../nix-agenda";
import { ActionButton } from "./Controls";

export interface NixAgendaViewProps {
  load: () => Promise<readonly NixAgendaEvent[]>;
  saving: boolean;
  onSave: (day: string, title: string) => Promise<readonly NixAgendaEvent[]>;
  onClose: () => void;
  googleCalendarLinked?: boolean;
  googleCalendarId?: string;
  googleCalendarName?: string;
  onDelete?: (id: number) => Promise<readonly NixAgendaEvent[]>;
  onOpenCalendarSettings?: () => void;
}

const weekdays = Array.from({ length: 7 }, (_, index) => ({
  index, date: new Date(2024, 0, 7 + index, 12),
}));

export function NixAgendaView(props: NixAgendaViewProps) {
  const now = new Date();
  const today = nixDayKey(now);
  const month = signal(new Date(now.getFullYear(), now.getMonth(), 1, 12));
  const selected = signal<Date | null>(null);
  const title = signal("");
  const events = signal<readonly NixAgendaEvent[]>([]);
  const saved = signal(false);
  const savedNotice = signal("");
  const error = signal("");
  let mounted = true;
  cleanup(() => { mounted = false; });

  const weeks = computed(() => nixAgendaWeeks(month()).map((days, index) => ({
    index, days: days.map((date, index) => ({ index, date, key: date ? nixDayKey(date) : "" })),
  })));
  const eventDays = computed(() => new Set(events().map((event) => event.day)));
  const dayEvents = computed(() => {
    const date = selected();
    return date ? events().filter((event) => event.day === nixDayKey(date)) : [];
  });

  void props.load().then((items) => {
    if (mounted) events.set(items);
  }, () => {
    if (mounted) error.set(localized("无法读取本机日程。", "Could not open the local agenda.", "Não foi possível carregar a agenda local."));
  });

  const changeMonth = (step: number) => {
    const current = month();
    month.set(new Date(current.getFullYear(), current.getMonth() + step, 1, 12));
  };
  const selectDay = (date: Date | null) => {
    if (props.saving) return;
    selected.set(date);
    saved.set(false);
    savedNotice.set("");
    error.set("");
  };
  const isSyncedEvent = (event: NixAgendaEvent) =>
    Boolean(event.googleEventId && (!props.googleCalendarId || event.googleCalendarId === props.googleCalendarId));
  const save = async () => {
    const date = selected();
    const value = title().trim();
    if (!date || !value || props.saving) return;
    saved.set(false);
    savedNotice.set("");
    error.set("");
    try {
      const day = nixDayKey(date);
      const items = await props.onSave(day, value);
      if (!mounted) return;
      events.set(items);
      title.set("");
      saved.set(true);
      const created = items.at(-1);
      if (created && isSyncedEvent(created)) {
        savedNotice.set(localized("已添加到日程并同步到 Google 日历。", "Event added and synced to Google Calendar.", "Evento marcado e sincronizado com o Google Agenda."));
      } else if (created?.googleSyncError) {
        savedNotice.set(localized("已保存到本机日程，但同步 Google 日历失败。", "Saved locally, but Google Calendar sync failed.", "Salvo na agenda local, mas falhou ao sincronizar com o Google Agenda."));
        error.set(created.googleSyncError);
      } else {
        savedNotice.set(localized("已添加到日程。", "Event added to the agenda.", "Evento marcado na agenda."));
      }
      Keyboard.dismiss();
    } catch {
      if (mounted) error.set(localized("无法保存。请重试。", "Could not save. Try again.", "Não foi possível salvar. Tente de novo."));
    }
  };
  const removeEvent = async (id: number) => {
    if (!props.onDelete || props.saving) return;
    error.set("");
    try {
      const items = await props.onDelete(id);
      if (mounted) events.set(items);
    } catch {
      if (mounted) error.set(localized("无法删除活动。", "Could not delete the event.", "Não foi possível remover o evento."));
    }
  };

  const eventName = () => localized("活动名称", "Event name", "Nome do evento");
  return (
    <View testID="nix-agenda" class="flex-1 min-h-0 rounded-3xl border border-border bg-card p-3">
      <View class="flex-row items-center justify-between gap-2 pb-1">
        <View class="flex-1 min-w-0">
          <Text role="header" class="text-lg font-semibold text-foreground">{localized("日程", "Agenda", "Agenda")}</Text>
          <Text class="text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>
            {props.googleCalendarLinked
              ? `${t("nixGoogleCalendarLinkedBadge")}${props.googleCalendarName ? ` · ${props.googleCalendarName}` : ""}`
              : t("nixGoogleCalendarLocalBadge")}
          </Text>
        </View>
        <View class="flex-row items-center gap-1.5 shrink-0">
          <If when={Boolean(props.onOpenCalendarSettings)}>
            <ActionButton
              testID="nix-agenda-google-sync"
              compact={true}
              label={props.googleCalendarLinked ? t("nixGoogleCalendarTitle") : t("nixGoogleCalendarLinkAction")}
              disabled={props.saving}
              onPress={() => props.onOpenCalendarSettings?.()}
            />
          </If>
          <ActionButton testID="nix-agenda-close" compact={true} label={t("close")} disabled={props.saving} onPress={props.onClose} />
        </View>
      </View>
      <Scroll class="flex-1 min-h-0" contentClass="gap-2 pb-1">
        <If when={selected()} else={
          <View class="gap-1">
            <Text class="text-muted-foreground text-sm">{localized("选择活动日期", "Choose a day for the event", "Escolha o dia do evento")}</Text>
            <View class="flex-row items-center justify-between gap-1">
              <Button testID="nix-agenda-prev-month" accessibilityLabel={localized("上个月", "Previous month", "Mês anterior")}
                onPress={() => changeMonth(-1)} class="min-w-11 h-10 items-center justify-center rounded-xl bg-muted">
                <Text class="text-lg text-foreground">‹</Text>
              </Button>
              <Text class="text-foreground text-sm font-semibold">{formatDate(month(), { month: "long", year: "numeric" })}</Text>
              <Button testID="nix-agenda-next-month" accessibilityLabel={localized("下个月", "Next month", "Próximo mês")}
                onPress={() => changeMonth(1)} class="min-w-11 h-10 items-center justify-center rounded-xl bg-muted">
                <Text class="text-lg text-foreground">›</Text>
              </Button>
            </View>
            <View class="flex-row gap-0.5">
              <Each of={weekdays} key={(day) => day.index}>
                {(day) => <View class="flex-1 items-center"><Text class="text-xs text-muted-foreground">
                  {formatDate(day().date, { weekday: "short" }).slice(0, 3)}
                </Text></View>}
              </Each>
            </View>
            <Each of={weeks()} key={(week) => week.index}>
              {(week) => <View class="flex-row gap-0.5">
                <Each of={week().days} key={(day) => day.index}>
                  {(cell) => <If when={cell().date} else={<View class="flex-1 h-8" />}>
                    <Button testID={cell().key === today ? "nix-agenda-today" : `nix-agenda-day-${cell().key}`}
                      accessibilityLabel={cell().date ? formatDate(cell().date!, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : ""}
                      onPress={() => selectDay(cell().date)}
                      class={`flex-1 h-8 rounded-lg items-center justify-center active:opacity-70 ${cell().key === today ? "bg-accent" : "bg-muted"}`}>
                      <Text class={cell().key === today ? "text-accent-foreground text-sm" : "text-foreground text-sm"}>{cell().date?.getDate()}</Text>
                      <If when={eventDays().has(cell().key)}>
                        <View class="w-1 h-1 rounded-full bg-primary" />
                      </If>
                    </Button>
                  </If>}
                </Each>
              </View>}
            </Each>
          </View>
        }>
          <View class="gap-2">
            <View class="flex-row items-center justify-between gap-2">
              <Text class="flex-1 text-muted-foreground text-xs">{selected() ? formatDate(selected()!, { day: "numeric", month: "long", year: "numeric" }) : ""}</Text>
              <ActionButton compact={true} label={localized("更改日期", "Change day", "Trocar dia")}
                disabled={props.saving} onPress={() => { Keyboard.dismiss(); selectDay(null); }} />
            </View>
            <Text role="header" class="text-foreground text-base font-semibold">
              {localized("活动叫什么？", "What’s the event called?", "Qual é o nome do evento?")}
            </Text>
            <View class="flex-row items-center gap-2">
              <Input testID="nix-agenda-event-name" accessibilityLabel={eventName()} placeholder={eventName()}
                value={title()} maxLength={nixEventTitleLimit} returnKeyType="send" disabled={props.saving}
                onChange={(event) => {
                  if (!props.saving) { title.set(event.value); saved.set(false); }
                }}
                onSubmit={() => void save()}
                class="flex-1 min-w-0 h-11 rounded-xl border border-input bg-muted px-3 text-sm text-foreground focus:border-ring" />
              <ActionButton testID="nix-agenda-save" compact={true} kind="primary" label={t("send")}
                disabled={props.saving || !title().trim()} onPress={() => void save()} />
            </View>
            <If when={saved()}>
              <Text role="alert" class="text-primary text-sm">
                {savedNotice() || localized("已添加到日程。", "Event added to the agenda.", "Evento marcado na agenda.")}
              </Text>
            </If>
            <If when={dayEvents().length > 0}>
              <Text role="header" class="text-muted-foreground text-xs">{localized("当天活动", "Events on this day", "Eventos deste dia")}</Text>
              <Each of={dayEvents()} key={(event) => event.id}>
                {(event) => (
                  <View class="flex-row items-center justify-between gap-2 rounded-xl border border-border bg-muted/50 px-2.5 py-1.5">
                    <View class="flex-1 min-w-0 gap-0.5">
                      <Text class="text-foreground text-sm">{event().title}</Text>
                      <If when={isSyncedEvent(event())}>
                        <Text class="text-verified text-xs">{t("nixGoogleCalendarTitle")} ✓</Text>
                      </If>
                    </View>
                    <If when={Boolean(props.onDelete)}>
                      <ActionButton
                        compact={true}
                        kind="danger"
                        label={localized("删除", "Remove", "Remover")}
                        accessibilityLabel={localized(`删除活动 ${event().title}`, `Remove event ${event().title}`, `Remover evento ${event().title}`)}
                        disabled={props.saving}
                        onPress={() => void removeEvent(event().id)}
                      />
                    </If>
                  </View>
                )}
              </Each>
            </If>
          </View>
        </If>
        <If when={error()}><Text role="alert" class="text-destructive text-xs">{error()}</Text></If>
      </Scroll>
    </View>
  );
}
