<p align="center">
  <a href="https://iejournalclub.github.io/"><img src="./logo-avatar.png?v=9" width="150" height="150" alt="IE Journal Club wave logo"></a>
</p>

<p align="center">
  <a href="https://iejournalclub.github.io/"><img src="./banner.png?v=8" width="100%" alt="IE Journal Club · Industrial Engineering Research"></a>
</p>

<p align="center">
  <a href="https://iejournalclub.github.io/"><img src="./docs/website.svg" height="36" alt="Club website"></a>
  <a href="https://calendar.google.com/calendar/embed?src=10eb41a77f34f2749855fe1f93c3d34d9043ee59370f0a56360593e4792b5ede%40group.calendar.google.com&amp;ctz=Asia%2FTehran"><img src="./docs/calendar.svg" height="36" alt="Google Calendar"></a>
  <a href="https://www.youtube.com/@IEJournalClub"><img src="./docs/youtube.svg" height="36" alt="YouTube"></a>
  <a href="https://t.me/IE_Jornal_Club"><img src="./docs/telegram.svg" height="36" alt="Telegram"></a>
  <a href="mailto:iejournalclub.sut@gmail.com"><img src="./docs/contact.svg" height="36" alt="Email us"></a>
</p>

At **IE Journal Club**, students, faculty and researchers read industrial engineering papers together. We examine the assumptions behind a result, test the methods in code and look for questions worth pursuing in a thesis or an industry project.

## One paper, three questions

Suppose a study finds that one central warehouse costs less than a network of regional warehouses. Each session format gives us a different way to question that conclusion.

### <img src="./docs/review.svg" width="28" height="28" align="absmiddle" alt=""> &nbsp; Paper discussions

**Is the comparison fair?** In a mock peer review, we check whether both designs meet the same delivery deadlines. If the paper leaves that unclear, what evidence would we ask the authors to add?

### <img src="./docs/research.svg" width="28" height="28" align="absmiddle" alt=""> &nbsp; Guest talks

**Where could a thesis begin?** A guest researcher guides us through key papers on supply chain resilience. One possible thesis question is how to choose warehouse locations when a single flood could shut down several sites at once.

### <img src="./docs/workshop.svg" width="28" height="28" align="absmiddle" alt=""> &nbsp; Replication workshops

**Can we reproduce the savings?** We rebuild the model and compare our costs with the published figures. Then we vary the duration of a warehouse closure. At what point, if any, does the regional network cost less?

## Bring a question to the club

We welcome work on optimization under uncertainty, logistics, scheduling, simulation, AI in operations, energy and human-centered systems.

To suggest a paper, give a talk or lead a workshop, email **[iejournalclub.sut@gmail.com](mailto:iejournalclub.sut@gmail.com)** with a link or a short outline and one question you’d like us to discuss.

Find announcements on [Telegram](https://t.me/IE_Jornal_Club) and dates in the [club calendar](https://calendar.google.com/calendar/embed?src=10eb41a77f34f2749855fe1f93c3d34d9043ee59370f0a56360593e4792b5ede%40group.calendar.google.com&ctz=Asia%2FTehran). Look for [recordings and session materials](https://iejournalclub.github.io/#recordings) on the website as they become available.

---

<details>
<summary><strong>🛠️ &nbsp; Maintaining the website</strong></summary>

This repository powers [iejournalclub.github.io](https://iejournalclub.github.io/). GitHub Pages serves the root of `main` directly. Open [index.html](./index.html) locally to preview the site. No build step is required.

1. **Add a session.** Edit [sessions.js](./sessions.js). Give each entry a unique, stable lowercase ID. Set its status to `upcoming` and use Tehran time. An empty list keeps the schedule section hidden.
2. **Share the recording.** Change the status to `past` and add a public YouTube URL in `video`. Include links to the paper, slides and code when available. Put the most recent past session first.
3. **Check the archive.** Preview the session card and test its links. [club.js](./club.js) renders the cards and [recording.js](./recording.js) handles video links.

Manage registration and the calendar separately. Keep attendee details, form responses and private meeting links out of this public repository.

The site uses locally hosted [Nunito](./OFL-Nunito.txt). [DM Sans](./OFL-DMSans.txt) and [Fraunces](./OFL-Fraunces.txt) remain available for existing club materials. All three fonts use the SIL Open Font License.

</details>


