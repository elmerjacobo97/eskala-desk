import { sharedProjectPath } from "@desk/core";

export function sharedProjectDocPath(projectToken: string, docToken: string): string {
  return `${sharedProjectPath(projectToken)}/${encodeURIComponent(docToken)}`;
}
