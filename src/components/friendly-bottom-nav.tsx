import type { CSSProperties } from "react";
import { Activity, Compass, Map as MapIcon, Users } from "lucide-react";
import { AvatarFace } from "@/components/avatar-face";
import { skierBadgeGlyph } from "@/lib/avatars";
import type { SessionMember } from "@/lib/sessions-types";
import "./friendly-bottom-nav.css";

export type NavKey = "carte" | "domaine" | "amis" | "sortie";

const tabs: { key: NavKey; label: string }[] = [
  { key: "carte", label: "Carte" },
  { key: "domaine", label: "Domaine" },
  { key: "amis", label: "Amis" },
  { key: "sortie", label: "Sortie" },
];

function Icon({ name }: { name: NavKey }) {
  const Glyph = { carte: MapIcon, domaine: Compass, amis: Users, sortie: Activity }[name];
  return <Glyph className="fn-svg" size={22} strokeWidth={2.2} aria-hidden="true" />;
}

export default function FriendlyBottomNav({
  active,
  onSelect,
  inSession,
  members,
  meId,
  selfAvatar,
  unread,
  recording,
}: {
  active: NavKey | null;
  onSelect: (key: NavKey) => void;
  inSession: boolean;
  members: SessionMember[];
  meId?: string;
  selfAvatar?: string | null;
  unread: number;
  recording: boolean;
}) {
  // Friends come first, followed by the current skier.
  const group = [...members.filter((m) => m.id !== meId), ...members.filter((m) => m.id === meId)];
  const avatars = inSession ? group.slice(0, 3) : [];

  return (
    <nav className="fn-nav" aria-label="Navigation principale">
      <div className="fn-surface">
        <div className="fn-grid">
          {tabs.map((tab) => {
            const selected = active === tab.key;
            const isFriends = tab.key === "amis";
            const isRecording = tab.key === "sortie" && recording;
            const showAvatars = isFriends && avatars.length > 0;
            const showCount = isFriends && inSession;
            const description = [
              tab.label,
              isFriends && inSession ? `${members.length} skieurs` : "",
              isFriends && unread > 0
                ? `${unread} message${unread > 1 ? "s" : ""} non lu${unread > 1 ? "s" : ""}`
                : "",
              isRecording ? "en cours" : "",
            ]
              .filter(Boolean)
              .join(", ");

            return (
              <button
                key={tab.key}
                type="button"
                className={`fn-tab fn-${tab.key}${selected ? " is-active" : ""}`}
                aria-current={selected ? "page" : undefined}
                aria-label={description}
                onClick={() => onSelect(tab.key)}
              >
                <span className="fn-content">
                  <span className={`fn-icon${showAvatars ? " fn-has-avatars" : ""}`}>
                    {showAvatars ? (
                      <span className="fn-avatars" data-count={avatars.length} aria-hidden="true">
                        {avatars.map((m, i) => {
                          const glyph = skierBadgeGlyph(
                            m.name,
                            m.id === meId ? (m.avatar ?? selfAvatar) : m.avatar,
                          );
                          return (
                            <span
                              className="fn-avatar"
                              key={m.id}
                              style={{ zIndex: 3 - i } as CSSProperties}
                            >
                              {glyph.avatarId ? (
                                <AvatarFace id={glyph.avatarId} size={23} />
                              ) : (
                                <span className="fn-initial">{glyph.text}</span>
                              )}
                            </span>
                          );
                        })}
                      </span>
                    ) : (
                      <Icon name={tab.key} />
                    )}
                    {isFriends && unread > 0 && (
                      <span className="fn-unread" aria-hidden="true">
                        {unread > 9 ? "9+" : unread}
                      </span>
                    )}
                    {isRecording && (
                      <span className="fn-recording" aria-hidden="true">
                        <span />
                      </span>
                    )}
                  </span>
                  <span className="fn-label">
                    {tab.label}
                    {showCount && <span className="fn-count">{members.length}</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
