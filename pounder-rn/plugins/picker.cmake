# Autolinking creates the picker target after project(appmodules).
# Disable LTO only for its generated props to keep both picker vtables.
function(petwrk_configure_picker)
  if(TARGET react_codegen_rnpicker)
    set_property(TARGET react_codegen_rnpicker PROPERTY INTERPROCEDURAL_OPTIMIZATION FALSE)
    target_compile_options(react_codegen_rnpicker PRIVATE -fno-lto)
  endif()
endfunction()
cmake_language(DEFER CALL petwrk_configure_picker)
