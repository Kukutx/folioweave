import type {
  MediaAsset,
  SiteProfile as AuthorProfile,
  Project,
  ProjectAction,
  ProjectBadge,
  ProjectCarouselImage,
  ProjectImage,
  ProjectMedia,
  ProjectStory,
  RichTextSegment,
} from "./schema.generated";

export type SiteSocialIcon = SiteProfile["site"]["socialLinks"][number]["icon"];
export type SiteRichTextSegment = RichTextSegment;
export type SiteStorySegment = SiteProfile["about"]["story"][number][number];
export type SiteMediaAsset = MediaAsset;
export type SiteProject = Project;
export type SiteProjectAction = ProjectAction;
export type SiteProjectBadge = ProjectBadge;
export type SiteProjectCarouselImage = ProjectCarouselImage;
export type SiteProjectImage = ProjectImage;
export type SiteProjectMedia = ProjectMedia;
export type SiteProjectStory = ProjectStory;

/** The published profile. An author may omit the blocks only some templates
 * render; publication fills them, so every template reads one complete shape. */
export type SiteProfile = AuthorProfile &
  Required<Pick<AuthorProfile, "photography" | "footerBook" | "interlude">>;
