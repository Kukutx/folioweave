import { siteLanguage } from "@/lib/site-language";
import type { BookingOptions } from "./options.generated";

const copy = {
  en: {
    titleTable: "Book a table",
    titleAppointment: "Book an appointment",
    button: "Book",
    location: "Where",
    party: "People",
    partyMore: "For more than {max} people, call us.",
    service: "Service",
    date: "Day",
    time: "Time",
    noTimes: "No times left on this day. Choose another.",
    noDays: "Online booking is not open at the moment. Call us or write to us.",
    name: "Name",
    phone: "Phone",
    email: "Email",
    notes: "Requests",
    notesHintTable: "Allergies, a high chair, a table outside…",
    notesHintAppointment:
      "Who you would like to see, allergies, anything we should know…",
    submit: "Send booking request",
    subject: "Booking request",
    people: "{count} people",
    sent: "Request sent. It is confirmed once we reply.",
    confirmNote: "This is a request: we confirm it by phone or message.",
    moreDays: "More days",
  },
  it: {
    titleTable: "Prenota un tavolo",
    titleAppointment: "Prenota un appuntamento",
    button: "Prenota",
    location: "Dove",
    party: "Persone",
    partyMore: "Per più di {max} persone, chiamaci.",
    service: "Servizio",
    date: "Giorno",
    time: "Orario",
    noTimes:
      "Non ci sono più orari liberi in questo giorno. Scegline un altro.",
    noDays:
      "Le prenotazioni online al momento sono chiuse. Chiamaci o scrivici.",
    name: "Nome",
    phone: "Telefono",
    email: "Email",
    notes: "Richieste",
    notesHintTable: "Allergie, seggiolone, tavolo all’aperto…",
    notesHintAppointment: "Con chi preferisci, allergie, cose utili da sapere…",
    submit: "Invia la richiesta",
    subject: "Richiesta di prenotazione",
    people: "{count} persone",
    sent: "Richiesta inviata. La prenotazione è confermata quando ti rispondiamo.",
    confirmNote:
      "È una richiesta: te la confermiamo per telefono o per messaggio.",
    moreDays: "Altri giorni",
  },
  zh: {
    titleTable: "预订餐位",
    titleAppointment: "预约服务",
    button: "预约",
    location: "门店",
    party: "人数",
    partyMore: "超过 {max} 人请致电我们。",
    service: "服务",
    date: "日期",
    time: "时间",
    noTimes: "这一天已没有可选时间，请换一天。",
    noDays: "目前暂不接受在线预约，请致电或给我们留言。",
    name: "姓名",
    phone: "电话",
    email: "邮箱",
    notes: "备注",
    notesHintTable: "过敏、儿童座椅、户外座位……",
    notesHintAppointment: "想找哪位服务人员、过敏情况或其他需要我们知道的事……",
    submit: "发送预约请求",
    subject: "预约请求",
    people: "{count} 人",
    sent: "请求已发送。我们回复确认后预约才算成功。",
    confirmNote: "这是预约请求：我们会通过电话或消息确认。",
    moreDays: "更多日期",
  },
} as const;

export type BookingCopy = {
  -readonly [Key in keyof typeof copy.en]: string;
} & {
  title: string;
  notesHint: string;
};

export function bookingCopy(
  locale: string,
  kind: NonNullable<BookingOptions["kind"]>,
  overrides: BookingOptions["copy"] = {},
): BookingCopy {
  const base = copy[siteLanguage(locale)];
  return {
    ...base,
    title: kind === "table" ? base.titleTable : base.titleAppointment,
    notesHint:
      kind === "table" ? base.notesHintTable : base.notesHintAppointment,
    ...overrides,
  };
}
