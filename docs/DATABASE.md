# Database and attendance rules

MongoDB stores classes, students, rosters, enrollments, sessions, attendance records, and calendar events. A normalized USN uniquely identifies a student. USNs remain strings so leading zeroes survive imports and exports.

Accounts store one role and optionally link to a unique student record. Classes link to their assigned teachers through `teacherIds`. The migration preserves the original teacher account collection and credentials. Classes without assignments remain visible to admins pending assignment, and existing enrollments, sessions, and marks keep their original IDs.

- A roster groups student IDs. A class retains independent enrollment records even when it shares a roster with other classes.
- An enrollment links one student to a class with inclusive effective-from and effective-until dates. Changes must preserve eligibility for completed sessions.
- A session belongs to a class. Date-only values describe the academic date; session start and end are UTC timestamps. A partial unique index prevents two non-cancelled sessions for a class at the same starting instant.
- Attendance links a session with an eligible enrollment. A unique compound index prevents duplicate marks. Transactions save every mark and the session completion revision together.
- Calendar events apply institution-wide or to selected classes. Completed sessions and archived class history are retained.

## Scheduling

The generator walks academic dates chronologically and adds each configured weekly time slot. A holiday skips the relevant date unless a teacher confirms an override. Target mode continues until the count is reached. Range mode stops at the inclusive end date. Endpoints validate date ranges and cap generation to 1,000 sessions within a ten-year search window. An interval ending exactly when another starts is adjacent. Separate periods on the same day are independent attendance units.

## Attendance calculations

Attendance is present marks divided by eligible completed sessions. A student without eligible completed sessions has an N/A percentage. Use integer comparisons at the 85% threshold, and round only for display.

For P present marks and T eligible completed sessions, the minimum consecutive sessions a student must attend is `max(0, ceil((85T − 100P)/15))`. A compliant student can miss up to `max(0, floor((100P − 85T)/85))`, capped by their remaining eligible scheduled sessions. Forecasts assume the current schedule and enrollment periods remain in effect.
