/** Recipe identity used by the editor and playable map. */
export const id = "orison-heartlands";

/** The model samples the climate between these two parallels. */
export const latitudeBounds = { topLatitude: 74, bottomLatitude: -74 } as const;

const gain = (title: string, base: number, description: string) => ({
  title,
  description,
  default: base,
  minimum: 0.7,
  maximum: 1.5,
});

/** Numeric controls shared by the editor and the recipe. Continental pins belong to studies. */
export const controls = {
  sea: {
    title: "Sea datum",
    description:
      "Raise the ocean against the crust. Without an anchor this also re-ranks continents.",
    minimum: -1,
    maximum: 1,
    default: 0.38,
  },
  compression: gain("Compression", 1.12, "Collision uplift and erosion feedback"),
  tropicalVapor: gain("Tropical vapor", 1.18, "Moisture supply during landscape evolution"),
  recovery: gain("Forest recovery", 1, "Canopy recovery and competition after disruption"),
} as const;
