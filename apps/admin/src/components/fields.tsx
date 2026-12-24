import type { ComponentProps, ReactNode } from 'react';
import { publicApi } from '@/lib/api';
import { unwrap } from '@gatherly/api-client';
import { input } from './form-parts';

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

/** A labelled box for the forms that create something. */
export function Field({ label, ...props }: { label: string } & ComponentProps<'input'>) {
  return (
    <Labelled label={label}>
      <input {...props} className={input} />
    </Labelled>
  );
}

export function LongField({ label, ...props }: { label: string } & ComponentProps<'textarea'>) {
  return (
    <Labelled label={label}>
      <textarea rows={3} {...props} className={input} />
    </Labelled>
  );
}

export function PictureField({ label }: { label: string }) {
  return (
    <Field label={label} name="picture" type="file" accept="image/jpeg,image/png,image/webp" />
  );
}

/** One city, or everywhere. */
export async function CityField() {
  const cities = unwrap(await publicApi.GET('/v1/cities'));
  return (
    <Labelled label="Where">
      <select name="cityId" className={input} defaultValue="">
        <option value="">Every city</option>
        {cities.map((city) => (
          <option key={city.id} value={city.id}>
            {city.name}
          </option>
        ))}
      </select>
    </Labelled>
  );
}
