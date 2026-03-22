export const READER_SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "structure", label: "Structure" },
  { id: "resources", label: "Resources" },
];

export function resolveReaderSection(sectionId) {
  return READER_SECTIONS.find((item) => item.id === sectionId) || READER_SECTIONS[0];
}
