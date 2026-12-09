import PropTypes from 'prop-types';

/**
 * Dropdown filter varian (dipakai di Produk, Detail Toko, dan Inventory).
 * options = hasil buildVariantOptions(): [{ value, label, count, group: 'type'|'name' }]
 */
const VariantFilterSelect = ({ value, onChange, options, className }) => {
  const types = options.filter((o) => o.group === 'type');
  const names = options.filter((o) => o.group === 'name');

  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Filter varian"
      className={className}
    >
      <option value="">Semua Varian</option>

      {types.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label} ({o.count} produk)
        </option>
      ))}

      {names.length > 0 && (
        <optgroup label="Pilih varian">
          {names.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label} ({o.count} produk)
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
};

VariantFilterSelect.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  options: PropTypes.arrayOf(PropTypes.object),
  className: PropTypes.string,
};

VariantFilterSelect.defaultProps = { options: [], className: '' };

export default VariantFilterSelect;
