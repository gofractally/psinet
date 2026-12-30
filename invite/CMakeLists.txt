# The wasm project's compiler flags and service libraries are available
# after its own CMakeLists has run. Add our targets without editing its tree.
if(NOT IS_WASM)
    cmake_language(DEFER CALL include "${PSINET_INVITE_SOURCE}/CMakeLists.txt")
    return()
endif()

file_prefix_maps(invite_maps "${PSINET_INVITE_SOURCE}" "invite/")
foreach(service IN ITEMS Invite RInvite)
    add_executable(${service} "${PSINET_INVITE_SOURCE}/src/${service}.cpp")
    target_mapped_include_directories(${service} PUBLIC "${PSINET_INVITE_SOURCE}/include")
    target_compile_options(${service} PRIVATE ${invite_maps})
    target_link_libraries(${service} PUBLIC services_system services_user psibase-service-simple-malloc Spki)
    set_target_properties(${service} PROPERTIES RUNTIME_OUTPUT_DIRECTORY "${ROOT_BINARY_DIR}")
    psibase_schema(${service} OUTPUT_DIRECTORY "${ROOT_BINARY_DIR}")
endforeach()

include("${PSINET_INVITE_SOURCE}/test/CMakeLists.txt")

# Keep the package identity and accounts used by existing clients. The
# two C++ modules and the query module are installed in one transaction.
set(ver "^${PSINET_PACKAGE_VERSION}")
psibase_package(
    OUTPUT "${ROOT_BINARY_DIR}/InviteService.psi"
    NAME InviteService
    VERSION ${PSINET_PACKAGE_VERSION}
    DESCRIPTION "Create invite links to apps. An invite can facilitate the creation of one or more new accounts."
    PACKAGE_DEPENDS "AccountsService(${ver})" "Credentials(${ver})" "HttpServer(${ver})"
                    "Nft(${ver})" "Tokens(${ver})"
    SERVICE invite
        WASM "${ROOT_BINARY_DIR}/Invite.wasm"
        SCHEMA "${ROOT_BINARY_DIR}/Invite-schema.json"
        SERVER invite+1
        INIT
    SERVICE invite+1
        WASM "${ROOT_BINARY_DIR}/RInvite.wasm"
        SCHEMA "${ROOT_BINARY_DIR}/RInvite-schema.json"
    SERVICE invite+2
        WASM "${PSINET_QUERY}.wasm"
        SCHEMA "${PSINET_QUERY}.schema.json"
        QUERY_SCHEMA "${PSINET_QUERY}.query.graphql"
    DEPENDS Invite-schema RInvite-schema
)
