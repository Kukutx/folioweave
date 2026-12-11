// The music player's wording. The plugin's server entry picks the page's
// language, so the browser receives only that one.
import { pickMessages } from "@/i18n/format";

const messages = {
  en: {
    label: "Music player",
    expand: "Expand player",
    collapse: "Collapse player",
    play: "Play",
    pause: "Pause",
    previous: "Previous track",
    next: "Next track",
    queue: "Playlist",
    volume: "Volume",
    repeat: "Repeat track",
    notes: "Colored notes",
    progress: "Playback progress",
    buffering: "Buffering — press to pause",
    playback: "Playback could not start. Press play to retry.",
    unavailable:
      "This track is unavailable. Try another track or press play to retry.",
    seek: "This audio cannot seek yet. Try again shortly.",
  },
  it: {
    label: "Lettore musicale",
    expand: "Espandi il lettore",
    collapse: "Riduci il lettore",
    play: "Riproduci",
    pause: "Pausa",
    previous: "Brano precedente",
    next: "Brano successivo",
    queue: "Playlist",
    volume: "Volume",
    repeat: "Ripeti il brano",
    notes: "Note colorate",
    progress: "Avanzamento della riproduzione",
    buffering: "Caricamento in corso, premi per mettere in pausa",
    playback:
      "Non è stato possibile avviare la riproduzione. Premi Riproduci per riprovare.",
    unavailable:
      "Questo brano non è disponibile. Scegline un altro o premi Riproduci per riprovare.",
    seek: "Non è ancora possibile spostarsi in questo audio. Riprova tra poco.",
  },
  zh: {
    label: "音乐播放器",
    expand: "展开播放器",
    collapse: "收起播放器",
    play: "播放",
    pause: "暂停",
    previous: "上一首",
    next: "下一首",
    queue: "播放列表",
    volume: "音量",
    repeat: "单曲循环",
    notes: "彩色音符",
    progress: "播放进度",
    buffering: "正在缓冲，点击暂停",
    playback: "无法开始播放，请点击播放重试。",
    unavailable: "这首音乐暂时无法播放，请重试或切换歌曲。",
    seek: "当前音频暂时无法跳转，请稍后重试。",
  },
};
export type MusicCopy = (typeof messages)["en"];

export function musicCopy(locale: string): MusicCopy {
  return pickMessages<MusicCopy>(messages, locale);
}
