import { external } from "@/lib/links";
import {
  ratingParts,
  reviewByline,
  reviewStars,
  type Rating,
  type Review,
} from "@/lib/reviews";

/** The template's class names for each part; the markup is the same in
 * every store template, the look is the template's own. */
export type ReviewsClasses = {
  section: string;
  container: string;
  head: string;
  title: string;
  ratings: string;
  list: string;
  item: string;
};

/**
 * What clients say (`store.reviews`) under the overall ratings on review
 * sites (`store.ratings`), each with the day it was read and a link to the
 * reviews. Nothing here is given to search engines as review data: Google
 * does not show stars a business publishes about itself, and the ratings
 * belong to the sites that collected them.
 */
export function ReviewsSection({
  reviews = [],
  ratings = [],
  title,
  locale,
  classes,
}: {
  reviews?: readonly Review[];
  ratings?: readonly Rating[];
  title: string;
  locale: string;
  classes: ReviewsClasses;
}) {
  if (!reviews.length && !ratings.length) return null;
  return (
    <section
      id="quotes"
      className={classes.section}
      aria-labelledby="quotes-title"
    >
      <div className={classes.container}>
        <div className={classes.head}>
          <h2 id="quotes-title" className={classes.title}>
            {title}
          </h2>
          {ratings.length > 0 && (
            <ul className={classes.ratings}>
              {ratings.map((rating) => {
                const parts = ratingParts(rating, locale);
                return (
                  <li key={rating.source}>
                    <strong>{parts.score}</strong> {parts.source}
                    {parts.count && <span> · {parts.count}</span>}
                    <span> · {parts.asOf}</span>
                    {parts.link && (
                      <>
                        {" · "}
                        <a href={parts.link.href} {...external(parts.link.href)}>
                          {parts.link.label}
                        </a>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {reviews.length > 0 && (
          <ul className={classes.list}>
            {reviews.map((review) => {
              const stars = review.rating && reviewStars(review.rating, locale);
              const [author, ...more] = reviewByline(review, locale);
              return (
                <li key={review.text}>
                  <figure className={classes.item}>
                    {stars && (
                      <p data-stars="" role="img" aria-label={stars.label}>
                        {stars.text}
                      </p>
                    )}
                    <blockquote cite={review.href}>
                      <p>{review.text}</p>
                    </blockquote>
                    <figcaption>
                      {author}
                      {more.map((part) => (
                        <span key={part}>
                          {" · "}
                          {review.href && part === review.source ? (
                            <a href={review.href} {...external(review.href)}>
                              {part}
                            </a>
                          ) : (
                            part
                          )}
                        </span>
                      ))}
                    </figcaption>
                  </figure>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
