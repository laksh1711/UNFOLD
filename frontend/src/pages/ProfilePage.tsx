import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

type Profile = {
  login: string;
  name: string | null;
  avatar_url: string;
  bio: string | null;
  followers: number;
  following: number;
  public_repos: number;
};

export function ProfilePage() {
  const { username = "" } = useParams();
  return <PublicProfile key={username} username={username} />;
}

function PublicProfile({ username }: { username: string }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
          signal: controller.signal,
          credentials: "omit",
        });
        if (response.status === 404) throw new Error(`GitHub profile @${username} was not found.`);
        if (response.status === 403 || response.status === 429) throw new Error("GitHub limited this request. Try again later.");
        if (!response.ok) throw new Error("Could not load this GitHub profile.");
        setProfile(await response.json());
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load profile.");
      }
    }
    void load();
    return () => controller.abort();
  }, [username]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      {error ? <p role="alert" className="text-danger">{error}</p> : profile ? (
        <article className="rounded-card border border-border bg-surface p-6">
          <header className="flex items-center gap-4">
            <img src={profile.avatar_url} alt="" width={72} height={72} className="rounded-full" />
            <div>
              <h1 className="text-xl font-semibold text-text">{profile.name || profile.login}</h1>
              <p className="text-muted">@{profile.login}</p>
            </div>
          </header>
          {profile.bio && <p className="mt-4 text-text">{profile.bio}</p>}
          <p className="mt-4 text-sm text-muted">{profile.followers} followers · {profile.following} following</p>
          <Link className="mt-4 inline-block text-sm text-accent hover:underline"
            to={`/search?${new URLSearchParams({ q: `user:${profile.login}` })}`}>
            Public repositories ({profile.public_repos})
          </Link>
        </article>
      ) : <p role="status" className="text-muted">Loading @{username}…</p>}
    </main>
  );
}
