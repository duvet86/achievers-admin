import type {
  Attendance,
  Chapter,
  SpreadsheetUser,
} from "~/models/spreadsheet";

import dayjs from "dayjs";
import type { Prisma } from "~/prisma/client";
import type { AppAbility } from "~/services/.server";
import { getVolunteersAsync } from "../admin.mentors/services.server";

import { prisma } from "~/db.server";
import { addCollectionToSpreadsheet } from "~/services/.server";

export async function exportMentorsToSpreadsheetAsync(
  ability: AppAbility,
  searchParams: URLSearchParams,
) {
  const chapterId = searchParams.get("chapterId");
  const matchingUsers = await getVolunteersAsync(
    ability,
    0,
    searchParams.get("searchTerm") ?? null,
    chapterId ? Number(chapterId) : null,
    (searchParams.get("sortFullName") ?? "asc") as Prisma.SortOrder,
    (searchParams.get("sortChapter") ?? undefined) as
      Prisma.SortOrder | undefined,
    (searchParams.get("sortChecksCompleted") ?? undefined) as
      Prisma.SortOrder | undefined,
    searchParams.get("onlyExpiredChecks") === "on",
    searchParams.get("includeArchived") === "on",
    null,
  );
  const mentors = await prisma.volunteer.findMany({
    where: { id: { in: matchingUsers.map(({ id }) => id) } },
    include: {
      chapter: true,
      importedHistory: {
        select: {
          error: true,
        },
      },
      approvalbyMRC: true,
      eoIProfile: true,
      induction: true,
      policeCheck: {
        orderBy: [{ expiryDate: "desc" }, { id: "desc" }],
        take: 1,
      },
      references: true,
      welcomeCall: true,
      wwcCheck: {
        orderBy: [{ expiryDate: "desc" }, { id: "desc" }],
        take: 1,
      },
    },
  });

  const mentorsById = new Map(mentors.map((mentor) => [mentor.id, mentor]));
  const orderedMentors = matchingUsers.map(({ id }) => mentorsById.get(id)!);

  const spreadsheetMentors = orderedMentors.map<SpreadsheetUser>((m) => ({
    "First Name": m.firstName,
    "Last Name": m.lastName,
    "Full Name": m.fullName,
    "Email address": m.email,
    "Additional email addresses (for intranet access)": m.additionalEmail ?? "",
    Mobile: Number(m.mobile.replace(/\D/g, "")),
    "Residential Address":
      m.addressStreet +
      " " +
      m.addressSuburb +
      " " +
      m.addressState +
      " " +
      m.addressPostcode,
    "Date of Birth":
      m.dateOfBirth !== null ? dayjs(m.dateOfBirth).format("MM/DD/YYYY") : "",
    "Over the age of 18 years?": m.eoIProfile?.isOver18 === true ? "Yes" : "No",
    "Approval to publish Potographs?": m.hasApprovedToPublishPhotos
      ? "Yes"
      : "No",
    "Approved by MRC?": m.approvalbyMRC ? "Yes" : "No",
    Chapter: (m.chapter.name as Chapter) ?? "Girraween",
    "Role(s)": "Mentor",
    "Induction Date": m.induction?.completedOnDate.toString() ?? "",
    Attendance: m.eoIProfile?.preferredFrequency as Attendance,
    "Police Check Renewal Date": m.policeCheck[0]?.expiryDate.toString() ?? "",
    "WWC Check Renewal Date": m.wwcCheck[0]?.expiryDate
      ? dayjs(m.wwcCheck[0].expiryDate).format("MM/DD/YYYY")
      : "",
    "Volunteer Agreement Complete":
      m.volunteerAgreementSignedOn !== undefined ? "Yes" : "No",
    "Emergency Contact Name": m.emergencyContactName ?? "",
    "Emergency Contact Number": (m.emergencyContactNumber ?? "").replace(
      /\D/g,
      "",
    ),
    "Emergency Contact Address": m.emergencyContactAddress ?? "",
    "Emergency Contact Relationship": m.emergencyContactRelationship ?? "",
    Occupation: m.eoIProfile?.occupation ?? "",
    "WWC Check Number": m.wwcCheck[0]?.wwcNumber ?? "",
    "Missing Information": m.importedHistory?.error ?? "",
    "End Date": m.endDate ? dayjs(m.endDate).format("MM/DD/YYYY") : "",
    "Is Archived": m.endDate !== null ? "Yes" : "No",
  }));

  return addCollectionToSpreadsheet(spreadsheetMentors);
}
