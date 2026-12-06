export function eligible(enrollment, date) {
  return (
    enrollment.effectiveFrom <= date &&
    (!enrollment.effectiveUntil || enrollment.effectiveUntil >= date)
  );
}

export function attendanceMetrics(present, conducted, remaining = 0) {
  const percentage = conducted ? (100 * present) / conducted : null;
  const compliant = conducted ? 100 * present >= 85 * conducted : null;
  const required = Math.max(
    0,
    Math.ceil((85 * conducted - 100 * present) / 15),
  );
  const safeAbsences = compliant
    ? Math.min(remaining, Math.floor((100 * present - 85 * conducted) / 85))
    : null;
  const projectedTotal = conducted + remaining;
  return {
    present,
    absent: conducted - present,
    conducted,
    remaining,
    percentage,
    compliant,
    required: conducted ? required : null,
    safeAbsences,
    canReach: projectedTotal
      ? 100 * (present + remaining) >= 85 * projectedTotal
      : null,
    maximumPercentage: projectedTotal
      ? (100 * (present + remaining)) / projectedTotal
      : null,
  };
}
