# Meterix Family-Specific Officer Model Matrix

- Non-NAWI instrument families: **29**
- Quantitative tests: **98**
- Explicit measurement fields: **327**

> NAWI retains its existing dedicated automatic MPE evaluator. These 29 families now use distinct per-test measurement schemas. Automatic statutory PASS/FAIL remains enabled only where a reviewed evaluator/rule is available; otherwise the Officer records the authorized determination against the displayed source criteria.

## AUTOMATIC_GRAVIMETRIC_FILLING
- **FILL_DEVIATION — Deviation of fills from average** (MEASUREMENT): Individual fill mass 1 [g] | Individual fill mass 2 [g] | Individual fill mass 3 [g] | Preset/nominal fill mass [g]
- **MATERIAL — Material test** (MEASUREMENT): Reference material mass [g] | Filled material mass [g] | Material/product tested
- **POWER — Power-supply influence** (ELECTRICAL): Fill/indication error at nominal supply [g] | Fill/indication error under supply influence [g] | Applied supply voltage [V]
- **PRESET — Preset value error** (MEASUREMENT): Preset target fill mass [g] | Actual/reference fill mass [g]
- **STATIC — Static influence-factor test** (MEASUREMENT): Reference static load [g] | Static indication [g] | Static influence condition
- **TEMPERATURE — Temperature influence** (TEMPERATURE): Reference fill mass at temperature condition [g] | Indicated/actual fill mass [g] | Test temperature [degC]

## AUTOMATIC_RAIL_WEIGHBRIDGE
- **ECCENTRICITY — Load receptor / eccentricity** (ECCENTRICITY): Indication at reference load position [kg] | Indication at displaced load position [kg] | Reference load used [kg]
- **IN_MOTION — In-motion wagon/train weighing** (MEASUREMENT): Reference wagon/train mass [kg] | In-motion indicated mass [kg] | Train/wagon speed during test [km/h] | Number of wagons included
- **STATIC — Static weighing** (MEASUREMENT): Reference static wagon/test mass [kg] | Static weighbridge indication [kg] | Wagon/test vehicle identifier
- **ZERO — Zero-setting accuracy** (MEASUREMENT): Expected zero indication [kg] | Observed zero indication [kg]

## BEAM_SCALES
- **BALANCE — Balance at no load** (MEASUREMENT): Reference zero/balance value [g] | Observed no-load balance indication [g] | Scale capacity used for test [kg]
- **INEQUALITY_ARMS — Inequality-of-arms error** (MEASUREMENT): Standard load used on each pan/arm [g] | Observed equivalent mass difference between arms [g] | Applied test load [kg]
- **SENSITIVITY — Sensitivity / sensitiveness** (MEASUREMENT): Base standard load [kg] | Small added standard mass [g] | Observed pointer/beam response [g]
- **SHIFT — Shift test** (ECCENTRICITY): Indication with central load placement [g] | Indication with shifted load placement [g] | Standard load used for shift test [kg]

## BULK_METERS
- **FLOW_ACCURACY — Accuracy over flow range** (FLOW): Reference volume passed [L] | Bulk-meter indicated volume [L] | Test flow rate [L/min] | Product temperature [degC]
- **REPEATABILITY — Repeatability** (REPEATABILITY): Indicated volume for repeated delivery 1 [L] | Indicated volume for repeated delivery 2 [L] | Indicated volume for repeated delivery 3 [L] | Reference volume for each delivery [L] | Repeatability flow rate [L/min]
- **ZERO — Zero/registration check** (MEASUREMENT): Register reading before no-flow hold [L] | Register reading after no-flow hold [L] | No-flow observation duration [min]

## CLINICAL_THERMOMETER
- **DURABILITY — Durability / marking permanence** (DURABILITY): Indication before durability exposure [degC] | Indication after durability exposure [degC] | Reference temperature used for comparison [degC]
- **ENVIRONMENT — Environmental influence** (TEMPERATURE): Reference temperature under influence condition [degC] | Thermometer indication under influence [degC] | Ambient/environment test temperature [degC]
- **STABILITY — Stability / repeatability** (REPEATABILITY): Thermometer repeat reading 1 [degC] | Thermometer repeat reading 2 [degC] | Thermometer repeat reading 3 [degC] | Reference temperature maintained [degC]
- **TEMPERATURE_ERROR — Temperature indication error** (TEMPERATURE): Reference bath/simulator temperature [degC] | Thermometer indication [degC] | Stabilization time [s]

## CNG_MEASURING_SYSTEM
- **DELIVERY_ERROR — Delivered mass error** (MEASUREMENT): Reference delivered CNG mass [kg] | Dispenser indicated mass [kg] | Delivery pressure [kPa] | Gas temperature [degC]
- **PRESSURE — Pressure influence / safety-related metrological checks** (PRESSURE): Reference mass at pressure-influence condition [kg] | Indicated mass at pressure-influence condition [kg] | Operating/test pressure [kPa]
- **REPEATABILITY — Repeatability** (REPEATABILITY): Repeated indicated delivery mass 1 [kg] | Repeated indicated delivery mass 2 [kg] | Repeated indicated delivery mass 3 [kg] | Reference mass per delivery [kg] | Delivery pressure [kPa]
- **TEMP — Temperature influence** (TEMPERATURE): Reference mass at temperature-influence condition [kg] | Indicated mass at temperature-influence condition [kg] | Gas/test temperature [degC]
- **ZERO — Zero check** (MEASUREMENT): Expected zero mass indication [kg] | Displayed mass at zero [kg]

## CONTINUOUS_ELECTRICAL_THERMOMETER
- **ENVIRONMENT — Environmental influence** (TEMPERATURE): Reference temperature during environmental exposure [degC] | Displayed temperature during environmental exposure [degC] | Environmental chamber temperature [degC]
- **MARKING_DURABILITY — Marking durability** (DURABILITY): Marking/readability rating before test | Marking/readability rating after test | Durability exposure duration [min]
- **POWER — Electrical influence** (ELECTRICAL): Indication at nominal supply [degC] | Indication under supply influence [degC] | Applied supply voltage [V] | Applied supply frequency [Hz]
- **RESPONSE — Response / continuous operation** (TIME): Initial indicated temperature [degC] | Final reference temperature [degC] | Time to reach prescribed response band [s]
- **TEMP_ERROR — Temperature indication error** (TEMPERATURE): Reference temperature [degC] | Continuous thermometer indication [degC] | Temperature point identifier

## COUNTER_MACHINES
- **FULL_LOAD_ERROR — Full-load error** (MEASUREMENT): Reference standard load at full-load point [kg] | Counter-machine indication [kg]
- **SENSITIVITY — Sensitiveness at full load** (MEASUREMENT): Full/required test load [kg] | Sensitivity increment [g] | Observed indication response [g]
- **SHIFT — Shift test** (ECCENTRICITY): Indication with central loading [kg] | Indication with shifted loading [kg] | Load used for shift test [kg]

## DISPENSING_MEASURES
- **CAPACITY_ERROR — Graduation capacity error** (VOLUME): Reference delivered volume [mL] | Volume represented by tested graduation [mL] | Graduation under test [mL]

## EVIDENTIAL_BREATH_ANALYSER
- **ACCURACY — Measurement accuracy** (MEASUREMENT): Reference ethanol concentration [mg/L] | Analyser result [mg/L] | Reference gas temperature [degC]
- **INFLUENCE — Environmental / interfering substances checks** (OTHER): Reference ethanol concentration [mg/L] | Result without interfering influence [mg/L] | Result with interfering/environmental influence [mg/L] | Interferent/environmental condition
- **REPEATABILITY — Repeatability** (REPEATABILITY): Repeated analyser result 1 [mg/L] | Repeated analyser result 2 [mg/L] | Repeated analyser result 3 [mg/L] | Reference concentration maintained [mg/L]
- **ZERO — Zero / blank check** (MEASUREMENT): Reference zero/blank concentration [mg/L] | Displayed result on zero/blank gas [mg/L]

## FABRIC_PLASTIC_TAPES
- **INTERVAL_ERROR — Length interval error** (LENGTH): Reference interval length [mm] | Tape interval length [mm] | Applied test tension [N] | Tape/test temperature [degC]

## FOLDING_SCALES
- **LENGTH_ERROR — Length error** (LENGTH): Reference length [m] | Measured folding-scale length [m] | Joint/segment position under test [m]

## GAS_METERS
- **DURABILITY — Durability** (DURABILITY): Meter error before durability test [%] | Meter error after durability test [%] | Gas volume passed during durability test [m3]
- **ERROR_CURVE — Error over required flow rates** (FLOW): Low-flow test point [m3/h] | Reference volume — low flow [m3] | Meter volume — low flow [m3] | Mid-flow test point [m3/h] | Reference volume — mid flow [m3] | Meter volume — mid flow [m3] | High-flow test point [m3/h] | Reference volume — high flow [m3] | Meter volume — high flow [m3]
- **PRESSURE_LOSS — Pressure loss** (PRESSURE): Pressure upstream of gas meter [Pa] | Pressure downstream of gas meter [Pa] | Flow rate during pressure-loss test [m3/h]
- **REPEATABILITY — Repeatability** (REPEATABILITY): Repeated gas-meter indication 1 [m3] | Repeated gas-meter indication 2 [m3] | Repeated gas-meter indication 3 [m3] | Reference volume for each run [m3] | Repeatability flow rate [m3/h]
- **TEMPERATURE — Temperature influence** (TEMPERATURE): Reference volume under temperature condition [m3] | Meter-indicated volume under temperature condition [m3] | Gas temperature [degC] | Ambient temperature [degC]
- **WME — Weighted mean error** (FLOW): Error at low-flow point [%] | Error at mid-flow point [%] | Error at high-flow point [%] | Weighted mean error determined by applicable rule [%]

## LENGTH_MEASURES_NON_FLEXIBLE
- **FULL_LENGTH_ERROR — Full-length error** (LENGTH): Reference full length [m] | Measured end-to-end length [m]
- **INTERVAL_ERROR — Graduation interval error** (LENGTH): Reference interval length [mm] | Measured graduation interval [mm] | Interval start position [mm]

## LIQUIDS_OTHER_THAN_WATER
- **DELIVERY_ERROR — Measurement error** (FLOW): Reference delivered volume [L] | Measuring-system indicated volume [L] | Test flow rate [L/min] | Liquid temperature [degC]
- **MIN_DELIVERY — Minimum measured quantity / Emin** (VOLUME): Reference volume at minimum measured quantity [L] | Indicated minimum measured quantity [L] | MMQ under test [L]
- **REPEATABILITY — Repeatability** (REPEATABILITY): Indicated volume for repeat delivery 1 [L] | Indicated volume for repeat delivery 2 [L] | Indicated volume for repeat delivery 3 [L] | Reference delivery volume [L] | Repeatability flow rate [L/min]
- **TEMP_DENSITY — Temperature / pressure / density correction** (TEMPERATURE): Measured liquid temperature [degC] | Measured liquid pressure [kPa] | Reference density used for correction [kg/m3] | Uncorrected measured volume [L] | System-corrected volume [L]

## LIQUID_CAPACITY_MEASURES
- **CAPACITY_ERROR — Capacity error** (VOLUME): Reference volume from standard measure [mL] | Actual capacity of measure [mL] | Marked nominal capacity [mL]

## LIQUOR_MEASURES
- **CAPACITY_ERROR — Capacity error** (VOLUME): Reference volume delivered [mL] | Actual measure capacity [mL] | Marked denomination [mL]

## MOISTURE_METERS
- **MOISTURE_ERROR — Moisture measurement error** (MEASUREMENT): Reference moisture content [% moisture] | Moisture-meter indication [% moisture] | Sample temperature [degC] | Commodity/calibration used
- **REPEATABILITY — Repeatability** (REPEATABILITY): Repeated moisture indication 1 [% moisture] | Repeated moisture indication 2 [% moisture] | Repeated moisture indication 3 [% moisture] | Reference moisture content [% moisture] | Sample temperature [degC]
- **TEMPERATURE — Sample/instrument temperature handling** (TEMPERATURE): Reference moisture value at test temperature [% moisture] | Meter indication at test temperature [% moisture] | Sample temperature [degC] | Instrument temperature [degC]

## OIL_QUANTITY_TAPES
- **GRADUATION_ERROR — Graduation error** (LENGTH): Reference graduation interval [mm] | Measured tape graduation interval [mm] | Applied tension [N]
- **ZERO_TO_LENGTH — Zero-to-length error** (LENGTH): Reference zero-to-length distance [m] | Measured zero-to-length distance [m] | Zero/end attachment contribution [mm]

## RADAR_SPEED
- **EMC — Electromagnetic susceptibility** (ELECTRICAL): Speed indication before EMC influence [km/h] | Speed indication during/after EMC influence [km/h] | Reference speed maintained [km/h] | Applied EMC condition
- **SENSITIVITY — Sensitivity / detection** (MEASUREMENT): Target reference speed [km/h] | Maximum reliable detection distance [m] | Recorded signal/sensitivity level
- **SPEED_ACCURACY — Speed indication accuracy** (SPEED): Reference target speed [km/h] | Radar-indicated speed [km/h] | Target distance during test [m]

## ROAD_VEHICLE_IN_MOTION
- **AXLE_LOAD — Single axle / axle-group load** (MEASUREMENT): Reference axle/axle-group load [kg] | In-motion axle/axle-group result [kg] | Axle/axle-group identifier | Vehicle speed during test [km/h]
- **DISCRIMINATION — Discrimination** (DISCRIMINATION): Base indicated mass [kg] | Applied small mass increment [kg] | Observed indication change [kg]
- **ECCENTRICITY — Eccentricity** (ECCENTRICITY): Result for reference wheel/path position [kg] | Result for displaced wheel/path position [kg] | Reference axle/test load [kg]
- **POWER — Power supply / disturbances** (ELECTRICAL): Mass error at nominal supply [kg] | Mass error under supply/disturbance condition [kg] | Applied supply voltage [V] | Applied power/disturbance condition
- **SPEED — Operating-speed influence** (SPEED): Reference vehicle speed [km/h] | System-measured/used speed [km/h] | Reference vehicle mass [kg] | WIM mass at this speed [kg]
- **STATIC — Static reference test** (MEASUREMENT): Reference static vehicle/test mass [kg] | Static system indication [kg]
- **TEMPERATURE — Static temperature** (TEMPERATURE): Reference static mass at temperature condition [kg] | System static indication at temperature condition [kg] | Ambient/test temperature [degC]
- **VEHICLE_MASS — In-motion vehicle mass** (MEASUREMENT): Reference vehicle mass [kg] | In-motion vehicle mass result [kg] | Vehicle speed during test [km/h]

## SPHYGMOMANOMETER
- **DEFLATION — Deflation rate** (PRESSURE): Pressure at start of deflation interval [kPa] | Pressure at end of deflation interval [kPa] | Elapsed deflation time [s]
- **DURABILITY — Pressure cycling / durability** (DURABILITY): Pressure indication before cycling [kPa] | Pressure indication after cycling [kPa] | Reference pressure used for comparison [kPa] | Pressure cycles applied
- **HYSTERESIS — Hysteresis** (HYSTERESIS): Indication on increasing pressure [kPa] | Indication on decreasing pressure [kPa] | Reference pressure at comparison point [kPa]
- **LEAKAGE — Air leakage** (LEAKAGE): Initial cuff pressure [kPa] | Cuff pressure after hold [kPa] | Hold duration [s]
- **MARKING_DURABILITY — Marking durability** (DURABILITY): Marking/readability rating before exposure | Marking/readability rating after exposure | Marking durability exposure duration [min]
- **PRESSURE_ERROR — Cuff pressure indication error** (PRESSURE): Reference cuff pressure [kPa] | Device-indicated cuff pressure [kPa] | Pressure point identifier
- **RAPID_EXHAUST — Rapid exhaust** (TIME): Pressure before rapid exhaust [kPa] | Pressure after rapid exhaust [kPa] | Measured exhaust time [s]

## STEEL_TAPE_MEASURES
- **INTERVAL_ERROR — Length interval error** (LENGTH): Reference interval length [mm] | Steel-tape interval length [mm] | Applied test tension [N] | Tape/test temperature [degC]

## SURVEYING_CHAINS
- **METRE_INTERVAL — Metre interval error** (LENGTH): Reference metre interval [m] | Measured chain metre interval [m] | Applied test tension [N]
- **OVERALL_LENGTH — Overall length error** (LENGTH): Reference overall chain length [m] | Measured overall chain length [m] | Applied test tension [N]

## TAXIMETER
- **DISTANCE — Distance measurement** (LENGTH): Reference distance travelled/simulated [km] | Taximeter distance indication [km] | Distance pulses/signals applied
- **FARE — Fare calculation** (MEASUREMENT): Fare calculated from approved tariff/test condition [INR] | Fare displayed by taximeter [INR] | Distance component used in fare test [km] | Time component used in fare test [s]
- **POWER — Electrical influence** (ELECTRICAL): Fare/distance indication at nominal supply | Fare/distance indication under supply influence | Applied supply voltage [V]
- **TIME — Elapsed-time measurement** (TIME): Reference elapsed time [s] | Taximeter elapsed-time indication [s]

## TOTALIZING_HOPPER_WEIGHERS
- **MATERIAL — Material test** (MEASUREMENT): Reference material mass [kg] | Indicated material mass [kg] | Material/product tested
- **STATIC_INFLUENCE — Influence-quantity static test** (MEASUREMENT): Reference static test load [kg] | Static indication under influence condition [kg] | Influence quantity/condition
- **TOTALIZED_LOAD — Totalized load accuracy** (MEASUREMENT): Reference totalized material mass [kg] | Hopper weigher totalized mass [kg] | Number of weighing cycles/dumps
- **ZERO — Zero/totalization controls** (MEASUREMENT): Expected zero/totalization baseline [kg] | Observed zero/totalization baseline [kg]

## VOLUMETRIC_CONTAINER_FILLING
- **DELIVERY — Delivery capacity accuracy** (VOLUME): Reference volume required by container [L] | Actual delivered/filled volume [L] | Marked container capacity [L]
- **REPEAT_DELIVERY — Two consecutive compliant deliveries** (REPEATABILITY): Reference target volume [L] | First delivered volume [L] | Second delivered volume [L]

## VOLUMETRIC_CONTAINER_LIQUID_DEVICE
- **CAPACITY_ERROR — Capacity / indication error** (VOLUME): Reference container capacity [L] | Device-indicated capacity [L] | Level/point under test
- **GRADUATION — Dipstick graduation** (VOLUME): Reference volume at selected dip/level [L] | Volume indicated by graduation/dipstick [L] | Graduation under test [L]

## WATER_METERS
- **HIGH_FLOW_ERROR — Metering accuracy — upper flow region** (FLOW): Reference volume passed through meter [L] | Meter-indicated volume [L] | Test flow rate — upper flow region [L/h] | Water temperature [degC]
- **LOW_FLOW_ERROR — Metering accuracy — lower flow region** (FLOW): Reference volume passed through meter [L] | Meter-indicated volume [L] | Test flow rate — lower flow region [L/h] | Water temperature [degC]
- **PRESSURE_LOSS — Loss of pressure** (PRESSURE): Pressure upstream of meter [kPa] | Pressure downstream of meter [kPa] | Flow rate during pressure-loss test [L/h]
- **STARTING_FLOW — Minimum starting flow** (FLOW): Lowest flow producing continuous meter movement [L/h] | Water temperature [degC] | Observation time [s]
- **TEMPERATURE — Temperature suitability (model approval)** (TEMPERATURE): Reference volume at test temperature [L] | Meter-indicated volume at test temperature [L] | Water test temperature [degC] | Ambient temperature [degC]
