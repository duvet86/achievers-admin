import { prisma } from "~/db.server";

export interface ResourceCommand {
  id: number;
  label: string;
  volunteerResource: {
    id: number;
    label: string;
    description: string | null;
    order: number;
    url: string;
  }[];
}

export async function getMentorResourceByIdAsync(resourceId: number) {
  return await prisma.volunteerResourceCategory.findUniqueOrThrow({
    where: {
      id: resourceId,
    },
    select: {
      id: true,
      label: true,
      volunteerResource: {
        select: {
          id: true,
          label: true,
          description: true,
          url: true,
          order: true,
        },
        orderBy: {
          order: "asc",
        },
      },
    },
  });
}

export async function upsertMentorResourcesAsync(
  resourceId: number,
  resource: ResourceCommand,
) {
  return await prisma.$transaction(async (tx) => {
    const upsertedCategory = await tx.volunteerResourceCategory.upsert({
      where: { id: resourceId },
      update: { label: resource.label },
      create: {
        label: resource.label,
        order: (await tx.volunteerResourceCategory.count()) + 1,
      },
      select: {
        id: true,
      },
    });

    // Delete omitted existing resources before saving submitted resources.
    // This preserves newly added rows, which use temporary non-database IDs,
    // and allows a deleted resource to be replaced by another with the same
    // unique label and URL in one save.
    if (resourceId > 0) {
      const existingResources = await tx.volunteerResource.findMany({
        where: { volunteerResourceCategoryId: upsertedCategory.id },
        select: { id: true },
      });
      const keptIds = resource.volunteerResource
        .map((item) => item.id)
        .filter((id) => id > 0);
      const removedIds = existingResources
        .map(({ id }) => id)
        .filter((id) => !keptIds.includes(id));

      if (removedIds.length > 0) {
        await tx.volunteerResource.deleteMany({
          where: {
            volunteerResourceCategoryId: upsertedCategory.id,
            id: { in: removedIds },
          },
        });
      }
    }

    await Promise.all(
      resource.volunteerResource.map((item) => {
        const data = {
          label: item.label,
          description: item.description,
          url: item.url,
          order: item.order,
          volunteerResourceCategoryId: upsertedCategory.id,
        };

        return item.id > 0
          ? tx.volunteerResource.update({
              where: { id: item.id },
              data,
            })
          : tx.volunteerResource.create({ data });
      }),
    );

    return upsertedCategory;
  });
}
