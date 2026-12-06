import type { FeedLevel, RoleSetup } from "@/lib/group/access";

export type Role = "pending" | "leader" | "guide" | "helper" | "admin";
export type Audience = FeedLevel;
export type ResourceAudience = Audience;
export type RsvpStatus = "kommer" | "kanskje" | "kan-ikke";

export type Me = {
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: Role;
  access: RoleSetup[];
};

export type Photo = {
  id: number;
  src: string;
  caption: string;
  placement: "hero" | "gallery";
  sortOrder: number;
};

export type HeroStyle = "script" | "title" | "text" | "chip";

export type HeroText = {
  id: string;
  text: string;
  x: number;
  y: number;
  color: string;
  style: HeroStyle;
};

export type Welcome = { kicker: string; title: string; body: string; hero: HeroText[] };

export const DEFAULT_HERO: HeroText[] = [
  { id: "script", text: "ditt slagord her", x: 6, y: 52, color: "#f7fbff", style: "script" },
  { id: "title", text: "Your Group", x: 6, y: 64, color: "#f7fbff", style: "title" },
  {
    id: "lead",
    text: "Et fellesskap for ungdom. Bytt ut denne teksten i Ledelse → Forside.",
    x: 6,
    y: 78,
    color: "#f7fbff",
    style: "text",
  },
  { id: "age", text: "Alder X–Y", x: 6, y: 90, color: "#f7fbff", style: "chip" },
  { id: "time", text: "Ukedag kl. 18.00", x: 28, y: 90, color: "#f7fbff", style: "chip" },
  { id: "place", text: "Your Venue", x: 54, y: 90, color: "#f7fbff", style: "chip" },
];

export type PublicEvent = {
  id: number;
  title: string;
  startsOn: string;
  startsAt: string;
  endsAt: string;
  location: string;
  summary: string;
  image: string | null;
  past: boolean;
  audience: Audience;
};

export type LeaderEvent = PublicEvent & { details: string; rsvpCount: number };

export type Announcement = {
  id: number;
  title: string;
  body: string;
  postedOn: string;
  image: string | null;
  createdAt: string;
  published: boolean;
  audience: Audience;
  expired: boolean;
};

export type Rsvp = {
  id: number;
  name: string;
  status: RsvpStatus;
  note: string;
  createdAt: string;
};

export type PublicResource = {
  id: number;
  title: string;
  description: string;
  link: string | null;
  note: string;
  audience: ResourceAudience;
  fileUrl: string | null;
};

export type ResourceItem = {
  id: number;
  title: string;
  description: string;
  hasLink: boolean;
  hasNote: boolean;
  hasFile: boolean;
  fileName: string | null;
  updatedAt: string;
  audience: ResourceAudience;
};

export type ResourceDetail = ResourceItem & {
  link: string | null;
  note: string;
  fileMime: string | null;
  fileData: string | null;
  fileUrl: string | null;
};

export type ChatMessage = {
  id: number;
  userId: string;
  author: string;
  body: string;
  createdAt: string;
};

export type Person = {
  userId: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
};
