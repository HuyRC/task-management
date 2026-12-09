import { useState } from 'react';

interface UserAvatarProps {
  avatarUrl?: string | null;
  letter: string;
  alt?: string;
}

/**
 * Renders the user's uploaded avatar image if available, falling back to
 * their initial letter if no image is set or loading fails.
 */
export function UserAvatar({ avatarUrl, letter, alt = 'Avatar' }: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = Boolean(avatarUrl && failedUrl === avatarUrl);

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={alt}
        onError={() => setFailedUrl(avatarUrl)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          borderRadius: '50%',
          display: 'block',
        }}
      />
    );
  }

  return <>{letter}</>;
}
