interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function CardSkeleton() {
  return (
    <div className="anime-card-skeleton">
      <Skeleton className="anime-card-skeleton__poster" />
      <Skeleton className="anime-card-skeleton__line" />
      <Skeleton className="anime-card-skeleton__short" />
    </div>
  );
}
