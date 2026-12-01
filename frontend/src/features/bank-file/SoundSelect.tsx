import {
  CheckIcon,
  isOptionsGroup,
  Select,
  type ComboboxItem,
  type ComboboxItemGroup,
  type OptionsFilter,
  type SelectProps,
} from '@mantine/core';
import styles from './SoundSelect.module.css';

type SoundOption = ComboboxItem & { description?: string };
type SoundSelectProps = Omit<SelectProps, 'data'> & {
  data: (SoundOption | { group: string; items: SoundOption[] })[];
};
const inputWrapperOrder: SelectProps['inputWrapperOrder'] = [
  'label',
  'input',
  'description',
  'error',
];
const classNames = { option: styles.optionRow };

function optionDescription(option: ComboboxItem) {
  return (option as SoundOption).description;
}

const filterSounds: OptionsFilter = ({ options, search }) => {
  const terms = search.trim().toLowerCase().replaceAll('×', 'x').split(/\s+/);
  const matches = (option: ComboboxItem) => {
    const text = `${option.label} ${optionDescription(option) ?? ''}`
      .toLowerCase()
      .replaceAll('×', 'x');
    return terms.every((term) => text.includes(term));
  };
  return options.flatMap<ComboboxItem | ComboboxItemGroup<ComboboxItem>>((option) => {
    if (!isOptionsGroup(option)) {
      return matches(option) ? [option] : [];
    }
    const items = option.items.filter(matches);
    return items.length ? [{ ...option, items }] : [];
  });
};

const renderSoundOption: NonNullable<SelectProps['renderOption']> = ({ option, checked }) => {
  const description = optionDescription(option);
  return (
    <>
      <span className={styles.option}>
        <span data-sound-label>{option.label}</span>
        {description && <span className={styles.detail}>{description}</span>}
      </span>
      {checked && <CheckIcon size={14} className={styles.check} aria-hidden />}
    </>
  );
};

export function SoundSelect({ data, value, description, searchable, ...props }: SoundSelectProps) {
  const selected = data
    .flatMap((option) => (isOptionsGroup(option) ? option.items : [option]))
    .find((option) => option.value === value);
  return (
    <Select
      {...props}
      data={data}
      value={value}
      searchable={searchable}
      description={selected?.description ?? description}
      classNames={classNames}
      inputWrapperOrder={inputWrapperOrder}
      filter={searchable ? filterSounds : undefined}
      renderOption={renderSoundOption}
      maxDropdownHeight="min(250px, 35vh)"
    />
  );
}
