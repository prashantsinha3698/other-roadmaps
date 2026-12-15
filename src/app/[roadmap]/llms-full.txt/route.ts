import { llmsFullTxt, textResponse } from "@/lib/llms";
import { roadmapFrom, roadmapParams, type RoadmapParams } from "@/lib/params";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = roadmapParams;

export async function GET(_req: Request, { params }: RoadmapParams) {
  return textResponse(llmsFullTxt(await roadmapFrom(params)));
}
