// When we answer quote requests, in Hamilton time.
// Change the settings here and every page follows.
const replyTime = (() => {
  const settings = {
    workingDays: 1, // 1 is the next working day
    by: 19, // 7 pm
    days: [1, 2, 3, 4, 5], // Monday to Friday. Sunday is 0.
    daysOff: [], // dates to skip, such as "2027-07-01"
  };
  const ZONE = "America/Toronto";

  // The same moment on a Hamilton clock
  const local = (date) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "2-digit",
        day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
      }).formatToParts(date).map((part) => [part.type, part.value])
    );
    return new Date(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`);
  };

  // When someone who writes at "from" hears back. Weekends and days off don't count.
  const by = (from = new Date(), { workingDays, by: hour, days, daysOff } = settings) => {
    const day = local(from);
    day.setUTCHours(hour, 0, 0, 0);
    for (let left = workingDays, tries = 0; left > 0 && tries < 400; tries += 1) {
      day.setUTCDate(day.getUTCDate() + 1);
      if (days.includes(day.getUTCDay()) && !daysOff.includes(day.toISOString().slice(0, 10))) left -= 1;
    }
    // Back from the Hamilton clock to the real moment, whatever the daylight time
    const guess = new Date(day.getTime() + 5 * 3600000);
    return new Date(guess.getTime() + (day.getTime() - local(guess).getTime()));
  };

  const promise = ({ workingDays } = settings) =>
    workingDays === 1 ? "by the end of the next working day" : `within ${workingDays} working days`;

  // "7 p.m. on Monday, January 4"
  const say = (date) => {
    const format = (options) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, ...options }).format(date);
    return `${format({ hour: "numeric", hour12: true })} on ${format({ weekday: "long", month: "long", day: "numeric" })}`;
  };

  return { settings, by, promise, say };
})();

if (typeof module === "object") module.exports = replyTime;
if (typeof document === "object") {
  document.querySelectorAll("[data-reply-promise]").forEach((text) => {
    text.textContent = replyTime.promise();
  });
}
