import type { Route } from "./+types/route";
import type { ResourceCommand } from "./services.server";

import { useFetcher, useNavigate } from "react-router";
import { useEffect, useRef, useState } from "react";
import { BinHalf, FloppyDisk, LineSpace, Plus } from "iconoir-react";

import { trackException } from "~/services/.server";
import { isStringNullOrEmpty } from "~/services";
import { Message, Textarea, Title } from "~/components";
import { Prisma } from "~/prisma/client";

import {
  getMentorResourceByIdAsync,
  upsertMentorResourcesAsync,
} from "./services.server";

export async function loader({ params }: Route.LoaderArgs) {
  if (params.resourceId === "new") {
    return {
      volunteerResource: {
        id: 0,
        label: "",
        volunteerResource: [
          {
            id: 0,
            label: "",
            url: "",
            description: "",
            order: 1,
          },
        ],
      },
    };
  }

  const volunteerResource = await getMentorResourceByIdAsync(
    Number(params.resourceId),
  );

  return { volunteerResource };
}

export async function action({ request, params }: Route.ActionArgs) {
  const jsonData = (await request.json()) as ResourceCommand;

  try {
    const { id } = await upsertMentorResourcesAsync(
      params.resourceId === "new" ? 0 : Number(params.resourceId),
      jsonData,
    );
    if (params.resourceId === "new") {
      // A fetcher does not follow redirects in the main UI. Return the new id
      // and let the component navigate so the new record's edit page opens.
      return { successMessage: "Success", newId: id };
    }
  } catch (e) {
    trackException(e);
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return {
        errorMessage:
          'A resource with that "label / link" combination, or a category with that label, already exists. Please choose different values.',
      };
    }
    return {
      errorMessage: "Something went wrong while saving. Please try again.",
    };
  }

  return { successMessage: "Success" };
}

export default function Index({
  loaderData: { volunteerResource },
}: Route.ComponentProps) {
  const { Form, submit, state, data } = useFetcher<{
    successMessage: string;
    errorMessage: string;
    newId?: number;
  }>();
  const navigate = useNavigate();
  // New (unsaved) links have id 0. Give each a unique negative temp id so
  // React keys are unique and the server's upsert (create branch) still works.
  const nextTempIdRef = useRef(-1);
  const [resource, setResource] = useState(() => ({
    ...volunteerResource,
    volunteerResource: volunteerResource.volunteerResource.map((item) =>
      item.id > 0 ? item : { ...item, id: nextTempIdRef.current-- },
    ),
  }));
  const [showSaveMessage, setShowSaveMessage] = useState(false);
  const draggingRowIndexRef = useRef<number | null>(null);

  useEffect(() => {
    if (data?.successMessage) {
      setShowSaveMessage(false);
    }
  }, [data?.successMessage]);

  useEffect(() => {
    if (data?.newId) {
      void navigate(`/admin/config/mentor-resources/${data.newId}`);
    }
  }, [data?.newId, navigate]);

  const onDragStart = (e: React.DragEvent<HTMLLIElement>, index: number) => {
    draggingRowIndexRef.current = index;
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = (e: React.DragEvent<HTMLLIElement>, index: number) => {
    e.preventDefault();

    if (draggingRowIndexRef.current === index) {
      return;
    }

    const newList = [...resource.volunteerResource];
    const targetItem = newList.splice(draggingRowIndexRef.current!, 1)[0];
    newList.splice(index, 0, targetItem);

    draggingRowIndexRef.current = index;
    setResource({ ...resource, volunteerResource: newList });
  };

  const onDragEnd = () => {
    draggingRowIndexRef.current = null;
  };

  const onFormSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    const formData = new FormData(e.currentTarget);

    const volunteerResourceJsonData = resource.volunteerResource.map(
      (_, index) => {
        const description = formData
          .get(`resource[${index}]['description']`)
          ?.toString();

        return {
          id: Number(formData.get(`resource[${index}]['id']`)!.toString()),
          label: formData.get(`resource[${index}]['label']`)!.toString(),
          url: formData.get(`resource[${index}]['url']`)!.toString(),
          description: isStringNullOrEmpty(description) ? null : description,
          order: index + 1,
        };
      },
    );

    void submit(
      {
        id: resource.id,
        label: formData.get("label")!.toString(),
        volunteerResource: volunteerResourceJsonData,
      },
      { method: "POST", encType: "application/json" },
    );
  };

  const onDeleteItemBtnClick = (index: number) => () => {
    if (!confirm("Are you sure you want to delete this item?")) {
      return;
    }

    setResource((prev) => ({
      ...prev,
      volunteerResource: prev.volunteerResource.filter((_, i) => i !== index),
    }));
    setShowSaveMessage(true);
  };

  const onAddNewBtnClick = () => {
    setResource((prev) => ({
      ...prev,
      volunteerResource: [
        ...prev.volunteerResource,
        {
          id: nextTempIdRef.current--,
          label: "",
          url: "",
          description: "",
          order: prev.volunteerResource.length + 1,
        },
      ],
    }));
  };

  return (
    <>
      <div className="flex flex-col gap-6 sm:flex-row">
        <Title>Configure mentor resource</Title>

        <Message
          result={data}
          successMessage={data?.successMessage}
          errorMessage={data?.errorMessage}
        />
      </div>

      {showSaveMessage && (
        <div
          className="border-warning bg-warning/10 mt-4 flex items-center gap-3 rounded-lg border p-3 text-sm"
          role="alert"
        >
          <span className="badge badge-warning">Unsaved changes</span>
          Items were removed. Click <span className="font-bold">Save</span> to
          make your changes permanent.
        </div>
      )}

      <Form onSubmit={onFormSubmit}>
        <fieldset disabled={state !== "idle"}>
          <div className="mt-4">
            <div className="border-primary flex gap-4 border-b py-4 font-bold">
              <div className="indicator w-full">
                <span className="indicator-item badge text-error">*</span>
                <label className="input w-full">
                  <span className="label">Category label</span>
                  <input
                    type="text"
                    placeholder="Category"
                    defaultValue={resource.label}
                    name="label"
                    required
                  />
                </label>
              </div>
            </div>

            <ul>
              {resource.volunteerResource.map(
                ({ id, label, url, description }, index) => (
                  <li
                    key={id}
                    draggable
                    onDragStart={(e) => onDragStart(e, index)}
                    onDragOver={(e) => onDragOver(e, index)}
                    onDragEnd={onDragEnd}
                    className="hover:bg-base-400 bg-base-200 my-4 flex cursor-move items-center gap-2 p-2"
                  >
                    <div className="flex w-12 items-center gap-2">
                      <LineSpace /> {index + 1}
                    </div>
                    <div className="flex flex-1 flex-col gap-2">
                      <div className="flex items-center justify-between gap-4">
                        <div className="indicator flex-1">
                          <span className="indicator-item badge text-error">
                            *
                          </span>
                          <input
                            type="text"
                            placeholder="Label"
                            className="input w-full"
                            defaultValue={label}
                            name={`resource[${index}]['label']`}
                            required
                          />
                        </div>
                        <div className="indicator flex-1">
                          <span className="indicator-item badge text-error">
                            *
                          </span>
                          <input
                            type="url"
                            placeholder="Link"
                            className="input w-full"
                            defaultValue={url}
                            name={`resource[${index}]['url']`}
                            required
                          />
                        </div>
                        <input type="hidden" name="resourceId" value={id} />
                      </div>

                      <Textarea
                        placeholder="Description"
                        maxLength={1000}
                        name={`resource[${index}]['description']`}
                        defaultValue={description ?? ""}
                      />
                    </div>

                    <input
                      type="hidden"
                      name={`resource[${index}]['id']`}
                      value={id}
                    />

                    <button
                      className="btn btn-error w-36"
                      onClick={onDeleteItemBtnClick(index)}
                      type="button"
                    >
                      <BinHalf /> Delete
                    </button>
                  </li>
                ),
              )}
            </ul>
          </div>

          <div className="mt-2 flex justify-between">
            <button
              className="btn btn-neutral"
              type="button"
              onClick={onAddNewBtnClick}
            >
              <Plus /> Add new link
            </button>

            <button className="btn btn-primary w-36" type="submit">
              <FloppyDisk /> Save
            </button>
          </div>
        </fieldset>
      </Form>
    </>
  );
}
