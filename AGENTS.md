<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Program content lives in src/lib/mrc-data.ts and renders via /programs/$slug — keeps one template for all programs.
- Glass surfaces use .glass/.glass-lg/.glass-ink and .btn-* classes in styles.css — keeps the look consistent.
- Data access uses the browser client with RLS; admin rights come from user_roles via has_role — first signup becomes admin.
- Community interactions persist in dedicated RLS-protected tables while official MRC editorial items remain explicit static seed content — prevents fabricated member activity.
- Book pages render only aggregate database engagement (no simulated presence or bot comments); BookReadingRoom is a link panel only — keeps public figures traceable to real records.
- Home and Community real-author shelves share CommunityBookshelf and read canonical book records; community-books stores only curated IDs and supplied purchase links — avoids duplicate catalog entries and divergent book details.
- Public reader metrics and competition rankings use aggregate-only database functions, while individual reviews and participation records remain protected by ownership and approved-membership policies — keeps public totals useful without exposing private activity.
